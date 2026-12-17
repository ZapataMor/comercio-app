package com.comercioapp

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.ViewManager
import com.facebook.react.uimanager.annotations.ReactProp

/**
 * La vista VidrioNativo para JS (components/VidrioNativo.tsx). Es una vista
 * hoja, sin hijos: lo que va encima del vidrio son vistas de React Native
 * hermanas. Va por la capa de compatibilidad de Fabric (ViewManager clásico),
 * sin codegen. Los colores llegan ya procesados (processColor) como número.
 */
class VidrioNativoManager : SimpleViewManager<VidrioNativoView>() {
  override fun getName() = "VidrioNativo"

  override fun createViewInstance(context: ThemedReactContext) = VidrioNativoView(context)

  @ReactProp(name = "fuente")
  fun setFuente(v: VidrioNativoView, valor: String?) { v.fuente = valor }

  @ReactProp(name = "radioCerrado", defaultFloat = 0f)
  fun setRadioCerrado(v: VidrioNativoView, valor: Float) { v.radioCerrado = valor; v.invalidate() }

  @ReactProp(name = "radioAbierto", defaultFloat = 0f)
  fun setRadioAbierto(v: VidrioNativoView, valor: Float) { v.radioAbierto = valor; v.invalidate() }

  @ReactProp(name = "altoCerrado", defaultFloat = 0f)
  fun setAltoCerrado(v: VidrioNativoView, valor: Float) { v.altoCerrado = valor; v.invalidate() }

  @ReactProp(name = "margenArriba", defaultFloat = 0f)
  fun setMargenArriba(v: VidrioNativoView, valor: Float) { v.margenArriba = valor; v.invalidate() }

  @ReactProp(name = "margen", defaultFloat = 0f)
  fun setMargen(v: VidrioNativoView, valor: Float) { v.margen = valor; v.invalidate() }

  @ReactProp(name = "zonasColumnas", defaultInt = 0)
  fun setZonasColumnas(v: VidrioNativoView, valor: Int) { v.zonasColumnas = valor }

  @ReactProp(name = "zonasFilas", defaultInt = 1)
  fun setZonasFilas(v: VidrioNativoView, valor: Int) { v.zonasFilas = valor }

  @ReactProp(name = "insetZonas", defaultFloat = 10f)
  fun setInsetZonas(v: VidrioNativoView, valor: Float) { v.insetZonas = valor }

  @ReactProp(name = "abierto", defaultBoolean = false)
  fun setAbierto(v: VidrioNativoView, valor: Boolean) { v.abierto = valor }

  @ReactProp(name = "tinte", defaultDouble = 0.0)
  fun setTinte(v: VidrioNativoView, valor: Double) { v.tinte = color(valor); v.invalidate() }

  @ReactProp(name = "luz", defaultDouble = 0.0)
  fun setLuz(v: VidrioNativoView, valor: Double) { v.luz = color(valor); v.invalidate() }

  @ReactProp(name = "base", defaultDouble = 0.0)
  fun setBase(v: VidrioNativoView, valor: Double) { v.base = color(valor); v.invalidate() }

  @ReactProp(name = "sombra", defaultDouble = 0.0)
  fun setSombra(v: VidrioNativoView, valor: Double) { v.sombra = color(valor); v.invalidate() }

  @ReactProp(name = "oscuro", defaultDouble = 0.0)
  fun setOscuro(v: VidrioNativoView, valor: Double) { v.oscuro = color(valor); v.invalidate() }

  @ReactProp(name = "desenfoque", defaultFloat = 3f)
  fun setDesenfoque(v: VidrioNativoView, valor: Float) { v.desenfoque = valor; v.invalidate() }

  @ReactProp(name = "refraccion", defaultFloat = 16f)
  fun setRefraccion(v: VidrioNativoView, valor: Float) { v.refraccion = valor; v.invalidate() }

  @ReactProp(name = "bisel", defaultFloat = 20f)
  fun setBisel(v: VidrioNativoView, valor: Float) { v.bisel = valor; v.invalidate() }

  @ReactProp(name = "dispersion", defaultFloat = 0.35f)
  fun setDispersion(v: VidrioNativoView, valor: Float) { v.dispersion = valor; v.invalidate() }

  @ReactProp(name = "saturacion", defaultFloat = 1.25f)
  fun setSaturacion(v: VidrioNativoView, valor: Float) { v.saturacion = valor; v.invalidate() }

  @ReactProp(name = "lupa", defaultFloat = 0.04f)
  fun setLupa(v: VidrioNativoView, valor: Float) { v.lupa = valor; v.invalidate() }

  override fun getExportedCustomDirectEventTypeConstants(): Map<String, Any> =
    mapOf(TonoFondoEvento.NOMBRE to mapOf("registrationName" to "onTonoFondo"))

  // processColor da el ARGB como número (en Android, con signo de 32 bits).
  private fun color(valor: Double): Int = valor.toLong().toInt()
}

class VidrioPackage : ReactPackage {
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> = emptyList()

  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> =
    listOf(VidrioNativoManager())
}
