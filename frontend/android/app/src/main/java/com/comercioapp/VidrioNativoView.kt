package com.comercioapp

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.RenderEffect
import android.graphics.RenderNode
import android.graphics.RuntimeShader
import android.graphics.Shader
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.Choreographer
import android.view.PixelCopy
import android.view.View
import android.view.ViewTreeObserver
import androidx.annotation.RequiresApi
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.bridge.WritableMap
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.uimanager.events.Event
import com.facebook.react.uimanager.util.ReactFindViewUtil
import java.lang.ref.WeakReference
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

/**
 * Vidrio líquido de verdad: dibuja lo que hay DETRÁS (la vista con el nativeID
 * `fuente`, por ejemplo la lista de Explorar) visto a través de un vidrio con
 * agua. Un sombreador AGSL (Android 13+) lo desenfoca un poco, lo curva hacia
 * adentro en el borde como una gota (refracción), separa los colores en el
 * borde, le da un tinte y le dibuja el bisel y el filo de luz.
 *
 * Cómo ve lo de atrás sin copiar píxeles: antes de cada cuadro (onPreDraw)
 * graba la vista `fuente` en un RenderNode propio (solo referencias a sus
 * listas de dibujo, así que es barato) con la transformación que la lleva a
 * las coordenadas del vidrio, y a ese RenderNode le pone el efecto. Grabar el
 * nodo no invalida esta vista: no hay cuadros de más.
 *
 * La forma también se anima aquí: con `altoCerrado` > 0 el vidrio es una
 * píldora de ese alto pegada abajo, y con `abierto` crece hasta llenar la vista
 * (el panel de todos los catálogos) con un resorte (ω 19, ζ 0,72), el mismo
 * que usa la app para el contenido.
 *
 * Contraste: con `zonasColumnas` > 0 mide, poco después de cada cuadro nuevo
 * (y como mucho unas 12 veces por segundo), qué tan claro se ve el vidrio en
 * cada zona de una rejilla sobre la forma (una por casilla) y lo avisa con
 * `onTonoFondo` ({ luminancias: [0–1, …] }, por filas). Copia una muestra
 * diminuta de la pantalla (PixelCopy) y toma la mediana de cada zona, así los
 * trazos finos de los íconos de encima casi no la mueven. JS decide con eso
 * si los íconos van claros u oscuros.
 */
class VidrioNativoView(context: Context) : View(context) {
  private val densidad = resources.displayMetrics.density

  // Props (en dp los tamaños; los colores en ARGB).
  var fuente: String? = null
    set(v) { field = v; objetivo = null; invalidate() }
  var radioCerrado = 0f
  var radioAbierto = 0f
  var altoCerrado = 0f
  var margenArriba = 0f
  /** Aire alrededor de la forma (dp), para que quepa la sombra exterior. */
  var margen = 0f
  var tinte = Color.TRANSPARENT
  var luz = Color.WHITE
  var base = Color.WHITE
  var sombra = Color.TRANSPARENT
  var oscuro = Color.TRANSPARENT
  var desenfoque = 3f
  var refraccion = 16f
  var bisel = 20f
  var dispersion = 0.35f
  var saturacion = 1.25f
  var lupa = 0.04f
  var zonasColumnas = 0
    set(v) { if (field != v) { field = v; ultimasLuminancias = null; pedirMedicion() } }
  var zonasFilas = 1
    set(v) { if (field != v) { field = v; ultimasLuminancias = null; pedirMedicion() } }
  /** Cuánto se encoge la forma (dp) antes de medir: el filo de luz no cuenta. */
  var insetZonas = 10f
  var abierto = false
    set(v) {
      if (field == v) return
      field = v
      meta = if (v) 1f else 0f
      arrancarResorte()
    }

  private var objetivo: WeakReference<View>? = null
  private val nodo: RenderNode? = if (Build.VERSION.SDK_INT >= 33) RenderNode("vidrio") else null
  private val sombreador: RuntimeShader? =
    if (Build.VERSION.SDK_INT >= 33) {
      // Si el sombreador no compila en algún teléfono, el vidrio no se dibuja
      // (queda el contenido de encima), pero la app no se cae.
      try { RuntimeShader(AGSL) } catch (e: RuntimeException) { Log.e("VidrioNativo", "El sombreador no compiló", e); null }
    } else {
      null
    }
  private val matrizYo = Matrix()
  private val matrizObjetivo = Matrix()
  private val inversa = Matrix()

  // Resorte de la forma: 0 píldora, 1 panel.
  private var progreso = 0f
  private var velocidad = 0f
  private var meta = 0f
  private var ultimoCuadro = 0L
  private var animando = false

  // La forma de ahora (en px de la vista), para medir el contraste.
  private val formaActual = RectF()
  private val matrizMedir = Matrix()
  private val manejador = Handler(Looper.getMainLooper())
  private var muestra: Bitmap? = null
  private var midiendo = false
  private var medicionPendiente = false
  private var ultimasLuminancias: FloatArray? = null
  private val medirLuego = Runnable { medir() }

  private val antesDeDibujar = ViewTreeObserver.OnPreDrawListener {
    if (Build.VERSION.SDK_INT >= 33) {
      grabar()
      pedirMedicion()
    }
    true
  }

  private val cuadro = object : Choreographer.FrameCallback {
    override fun doFrame(tiempo: Long) {
      val dt = if (ultimoCuadro == 0L) 1f / 60f else ((tiempo - ultimoCuadro) / 1e9f).coerceIn(0f, 1f / 30f)
      ultimoCuadro = tiempo
      val pasos = 4
      val h = dt / pasos
      repeat(pasos) {
        val aceleracion = -RIGIDEZ * (progreso - meta) - AMORTIGUACION * velocidad
        velocidad += aceleracion * h
        progreso += velocidad * h
      }
      if (abs(progreso - meta) < 0.0005f && abs(velocidad) < 0.01f) {
        progreso = meta
        velocidad = 0f
        animando = false
      } else {
        Choreographer.getInstance().postFrameCallback(this)
      }
      // Un cuadro nuevo: onPreDraw vuelve a grabar con la forma de ahora.
      invalidate()
    }
  }

  private fun arrancarResorte() {
    if (!isAttachedToWindow) {
      progreso = meta
      velocidad = 0f
      invalidate()
      return
    }
    if (animando) return
    animando = true
    ultimoCuadro = 0L
    Choreographer.getInstance().postFrameCallback(cuadro)
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    viewTreeObserver.addOnPreDrawListener(antesDeDibujar)
    if (progreso != meta) arrancarResorte()
  }

  override fun onDetachedFromWindow() {
    viewTreeObserver.removeOnPreDrawListener(antesDeDibujar)
    manejador.removeCallbacks(medirLuego)
    medicionPendiente = false
    Choreographer.getInstance().removeFrameCallback(cuadro)
    animando = false
    progreso = meta
    velocidad = 0f
    objetivo = null
    super.onDetachedFromWindow()
  }

  /** La vista de atrás: se busca por nativeID subiendo desde el vidrio (y nunca un ancestro suyo). */
  private fun buscarObjetivo(): View? {
    objetivo?.get()?.let { if (it.isAttachedToWindow) return it }
    val id = fuente ?: return null
    var padre = parent
    while (padre is View) {
      val encontrada = ReactFindViewUtil.findView(padre, id)
      if (encontrada != null && !esAncestro(encontrada)) {
        objetivo = WeakReference(encontrada)
        return encontrada
      }
      padre = padre.parent
    }
    // Un Modal de React Native tiene su propia ventana. Su carrusel sigue
    // en la actividad y se identifica con un nativeID único por pantalla.
    val decor = (context as? ReactContext)?.currentActivity?.window?.decorView ?: return null
    if (decor === rootView) return null
    return ReactFindViewUtil.findView(decor, id)?.also { objetivo = WeakReference(it) }
  }

  private fun esAncestro(v: View): Boolean {
    var p = parent
    while (p != null) {
      if (p === v) return true
      p = p.parent
    }
    return false
  }

  @RequiresApi(33)
  private fun grabar() {
    val nodo = nodo ?: return
    val sombreador = sombreador ?: return
    val w = width
    val h = height
    if (w <= 0 || h <= 0 || !isShown) return
    nodo.setPosition(0, 0, w, h)
    val lienzo = nodo.beginRecording(w, h)
    try {
      // Primero el fondo de la pantalla: lo transparente de atrás deja verlo,
      // y un nodo vacío Android no lo dibuja (ni le aplica el efecto).
      lienzo.drawColor(base or 0xFF000000.toInt())
      val fondo = buscarObjetivo()
      if (fondo != null && fondo.isAttachedToWindow && fondo.width > 0) {
        // Del espacio de la vista de atrás al del vidrio: (yo)⁻¹ · (ella).
        // transformMatrixToGlobal compone sobre la matriz: hay que reiniciarla.
        matrizObjetivo.reset()
        matrizYo.reset()
        fondo.transformMatrixToGlobal(matrizObjetivo)
        transformMatrixToGlobal(matrizYo)
        if (matrizYo.invert(inversa)) {
          matrizObjetivo.postConcat(inversa)
          lienzo.concat(matrizObjetivo)
          fondo.draw(lienzo)
        }
      }
    } finally {
      nodo.endRecording()
    }
    actualizarEfecto(sombreador, nodo, w.toFloat(), h.toFloat())
  }

  @RequiresApi(33)
  private fun actualizarEfecto(s: RuntimeShader, nodo: RenderNode, w: Float, h: Float) {
    val d = densidad
    val p = progreso
    val pc = p.coerceIn(0f, 1f)
    val m = margen * d
    val abajo = h - m
    val arriba = m + margenArriba * d
    val altoC = if (altoCerrado > 0f) min(altoCerrado * d, abajo - arriba) else abajo - arriba
    val altoForma = altoC + (abajo - arriba - altoC) * p
    // Al cambiar de forma se angosta un poco por la mitad, como una gota.
    val apretar = if (altoCerrado > 0f) sin(PI * pc).toFloat() * 0.07f else 0f
    val anchoForma = (w - 2f * m) * (1f - apretar)
    val izquierda = (w - anchoForma) / 2f
    val superior = abajo - altoForma
    val rc = (if (radioCerrado > 0f) radioCerrado else altoC / d / 2f) * d
    val ra = (if (radioAbierto > 0f) radioAbierto else radioCerrado) * d
    val radio = min(rc + (ra - rc) * pc, min(anchoForma, altoForma) / 2f)

    formaActual.set(izquierda, superior, izquierda + anchoForma, abajo)
    s.setFloatUniform("forma", izquierda, superior, izquierda + anchoForma, abajo)
    s.setFloatUniform("sombraGeo", 7f * d, 16f * d)
    s.setFloatUniform("radio", radio)
    s.setFloatUniform("bisel", bisel * d)
    s.setFloatUniform("refraccion", refraccion * d)
    s.setFloatUniform("dispersion", dispersion)
    s.setFloatUniform("saturacion", saturacion)
    s.setFloatUniform("lupa", lupa)
    s.setFloatUniform("tinte", Color.red(tinte) / 255f, Color.green(tinte) / 255f, Color.blue(tinte) / 255f, Color.alpha(tinte) / 255f)
    s.setFloatUniform("luz", Color.red(luz) / 255f, Color.green(luz) / 255f, Color.blue(luz) / 255f, Color.alpha(luz) / 255f)
    s.setFloatUniform("base", Color.red(base) / 255f, Color.green(base) / 255f, Color.blue(base) / 255f, 1f)
    s.setFloatUniform("sombra", Color.red(sombra) / 255f, Color.green(sombra) / 255f, Color.blue(sombra) / 255f, Color.alpha(sombra) / 255f)
    s.setFloatUniform("oscuro", Color.red(oscuro) / 255f, Color.green(oscuro) / 255f, Color.blue(oscuro) / 255f, Color.alpha(oscuro) / 255f)

    val refraccionEfecto = RenderEffect.createRuntimeShaderEffect(s, "fondo")
    val radioBlur = desenfoque * d
    nodo.setRenderEffect(
      if (radioBlur >= 0.5f) {
        RenderEffect.createChainEffect(refraccionEfecto, RenderEffect.createBlurEffect(radioBlur, radioBlur, Shader.TileMode.CLAMP))
      } else {
        refraccionEfecto
      },
    )
  }

  /** Mide un poco después del último cuadro (cuando la pantalla ya lo mostró). */
  private fun pedirMedicion() {
    if (zonasColumnas <= 0 || medicionPendiente) return
    medicionPendiente = true
    manejador.postDelayed(medirLuego, 80)
  }

  private fun medir() {
    medicionPendiente = false
    if (Build.VERSION.SDK_INT < 33 || zonasColumnas <= 0 || !isAttachedToWindow || !isShown) return
    if (midiendo) {
      pedirMedicion()
      return
    }
    val ventana = (context as? ReactContext)?.currentActivity?.window ?: return
    val zona = RectF(formaActual)
    if (zona.width() < 8f || zona.height() < 8f) return
    val inset = insetZonas * densidad
    zona.inset(min(inset, zona.width() / 4f), min(inset, zona.height() / 4f))
    matrizMedir.reset()
    transformMatrixToGlobal(matrizMedir)
    matrizMedir.mapRect(zona)
    val origen = Rect(zona.left.roundToInt(), zona.top.roundToInt(), zona.right.roundToInt(), zona.bottom.roundToInt())
    val decor = ventana.decorView
    if (!origen.intersect(0, 0, decor.width, decor.height) || origen.width() < 4 || origen.height() < 4) return
    val columnas = zonasColumnas
    val filas = zonasFilas.coerceAtLeast(1)
    val ancho = columnas * MUESTRA_ZONA_ANCHO
    val alto = filas * MUESTRA_ZONA_ALTO
    val bmp = muestra?.takeIf { it.width == ancho && it.height == alto }
      ?: Bitmap.createBitmap(ancho, alto, Bitmap.Config.ARGB_8888).also { muestra = it }
    midiendo = true
    try {
      PixelCopy.request(ventana, origen, bmp, { resultado ->
        midiendo = false
        if (isAttachedToWindow && resultado == PixelCopy.SUCCESS && columnas == zonasColumnas && filas == zonasFilas.coerceAtLeast(1)) {
          analizar(bmp, columnas, filas)
        }
      }, manejador)
    } catch (e: RuntimeException) {
      midiendo = false
    }
  }

  /** Mediana de la luminancia de cada zona; avisa solo si alguna cambió. */
  private fun analizar(bmp: Bitmap, columnas: Int, filas: Int) {
    val pixeles = IntArray(bmp.width * bmp.height)
    bmp.getPixels(pixeles, 0, bmp.width, 0, 0, bmp.width, bmp.height)
    val luminancias = FloatArray(columnas * filas)
    val zona = FloatArray(MUESTRA_ZONA_ANCHO * MUESTRA_ZONA_ALTO)
    for (f in 0 until filas) {
      for (col in 0 until columnas) {
        var i = 0
        for (y in f * MUESTRA_ZONA_ALTO until (f + 1) * MUESTRA_ZONA_ALTO) {
          for (x in col * MUESTRA_ZONA_ANCHO until (col + 1) * MUESTRA_ZONA_ANCHO) {
            val p = pixeles[y * bmp.width + x]
            // Luminancia relativa en luz lineal, incluso para fondos saturados.
            zona[i++] = Color.luminance(p)
          }
        }
        zona.sort()
        luminancias[f * columnas + col] = zona[zona.size / 2]
      }
    }
    val antes = ultimasLuminancias
    if (antes != null && antes.size == luminancias.size && antes.indices.all { abs(antes[it] - luminancias[it]) < 0.008f }) return
    val reactContext = context as? ReactContext ?: return
    val dispatcher = UIManagerHelper.getEventDispatcherForReactTag(reactContext, id) ?: return
    ultimasLuminancias = luminancias
    dispatcher.dispatchEvent(TonoFondoEvento(UIManagerHelper.getSurfaceId(this), id, luminancias))
  }

  override fun onDraw(canvas: Canvas) {
    super.onDraw(canvas)
    if (Build.VERSION.SDK_INT < 33) return
    val nodo = nodo ?: return
    if (!canvas.isHardwareAccelerated) return
    if (!nodo.hasDisplayList()) grabar()
    if (nodo.hasDisplayList()) canvas.drawRenderNode(nodo)
  }

  companion object {
    // Resorte de la forma (masa 1): ω = 19 rad/s, ζ = 0,72. En JS:
    // Animated.spring({ stiffness: 361, damping: 27.4, mass: 1 }).
    const val RIGIDEZ = 361f
    const val AMORTIGUACION = 27.4f
    private const val MUESTRA_ZONA_ANCHO = 16
    private const val MUESTRA_ZONA_ALTO = 10

    /**
     * `fondo`: lo de atrás ya desenfocado (premultiplicado). Todo en píxeles,
     * en coordenadas del vidrio. La forma es un rectángulo redondeado.
     */
    private const val AGSL = """
      uniform shader fondo;
      uniform float4 forma;
      uniform float radio;
      uniform float bisel;
      uniform float refraccion;
      uniform float dispersion;
      uniform float saturacion;
      uniform float lupa;
      uniform float4 tinte;
      uniform float4 luz;
      uniform float4 base;
      uniform float4 sombra;
      uniform float4 oscuro;
      uniform float2 sombraGeo;

      float caja(float2 p, float2 b, float r) {
        float2 q = abs(p) - b + r;
        return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
      }

      half4 main(float2 xy) {
        float2 centro = (forma.xy + forma.zw) * 0.5;
        float2 medio = max((forma.zw - forma.xy) * 0.5, float2(1.0));
        float r = min(radio, min(medio.x, medio.y));
        float2 p = xy - centro;
        float d = caja(p, medio, r);

        // Afuera: solo la sombra, corrida hacia abajo y difusa.
        float ds = caja(p - float2(0.0, sombraGeo.x), medio, r);
        float alfaSombra = sombra.a * (1.0 - smoothstep(-sombraGeo.y * 0.4, sombraGeo.y, ds));
        half4 sombraCol = half4(half3(sombra.rgb * alfaSombra), half(alfaSombra));
        if (d > 1.0) { return sombraCol; }

        // Normal hacia afuera (diferencias finitas de la distancia al borde).
        float e = 0.8;
        float2 n = float2(caja(p + float2(e, 0.0), medio, r) - caja(p - float2(e, 0.0), medio, r),
                          caja(p + float2(0.0, e), medio, r) - caja(p - float2(0.0, e), medio, r));
        n = n / max(length(n), 0.0001);

        // Perfil del bisel: plano adentro y cada vez más inclinado hacia el
        // borde (un cuarto de círculo), como el canto de una gota de agua.
        float prof = max(-d, 0.0);
        float t = clamp(1.0 - prof / bisel, 0.0, 1.0);
        float perfil = 1.0 - sqrt(max(1.0 - t * t, 0.0));

        // Refracción: cerca del borde se ve lo que está más adentro (curvado);
        // en el centro, un poco de aumento como a través de agua.
        float2 desp = -n * perfil * refraccion - p * lupa;
        float2 m = xy + desp;
        half4 cr = fondo.eval(m + desp * dispersion);
        half4 cg = fondo.eval(m);
        half4 cb = fondo.eval(m - desp * dispersion);
        float4 col = float4(cr.r, cg.g, cb.b, cg.a);

        // Lo transparente de atrás deja ver el fondo de la pantalla.
        float3 rgb = col.rgb + base.rgb * (1.0 - col.a);

        // Color más vivo, como a través del agua, y el tinte del vidrio.
        float l = dot(rgb, float3(0.2126, 0.7152, 0.0722));
        rgb = mix(float3(l), rgb, saturacion);
        // El tinte pesa más en el centro (ahí va el texto) y menos en el canto,
        // donde se luce la refracción.
        rgb = mix(rgb, tinte.rgb, tinte.a * mix(1.0, 0.3, perfil));

        // Luz de arriba a la izquierda: el bisel se aclara de ese lado y se
        // oscurece apenas del otro; el filo brilla en las dos esquinas.
        float2 L = normalize(float2(-0.5, -0.86));
        float lado = dot(n, L);
        rgb += luz.rgb * luz.a * perfil * perfil * (0.10 + 0.26 * lado);
        rgb = mix(rgb, oscuro.rgb, oscuro.a * perfil * perfil * clamp(-lado, 0.0, 1.0));
        float filo = 1.0 - smoothstep(0.0, 1.8, prof);
        float brillo = 0.22 + 0.78 * pow(abs(lado), 1.6);
        rgb = mix(rgb, luz.rgb, clamp(filo * luz.a * brillo, 0.0, 1.0));
        // Un segundo filo, más tenue, un poco más adentro (el grosor del vidrio).
        float filo2 = smoothstep(2.6, 3.6, prof) * (1.0 - smoothstep(3.6, 5.5, prof));
        rgb += luz.rgb * luz.a * filo2 * 0.10 * max(lado, 0.0);

        float a = clamp(0.5 - d, 0.0, 1.0);
        return half4(half3(clamp(rgb, 0.0, 1.0) * a), half(a)) + sombraCol * half(1.0 - a);
      }
    """
  }
}

/** Qué tan claro se ve el vidrio en cada zona (0 negro, 1 blanco), por filas. */
class TonoFondoEvento(surfaceId: Int, viewId: Int, private val luminancias: FloatArray) :
  Event<TonoFondoEvento>(surfaceId, viewId) {
  override fun getEventName() = NOMBRE

  override fun getEventData(): WritableMap =
    Arguments.createMap().apply {
      putArray("luminancias", Arguments.createArray().apply { luminancias.forEach { pushDouble(it.toDouble()) } })
    }

  companion object {
    const val NOMBRE = "topTonoFondo"
  }
}
