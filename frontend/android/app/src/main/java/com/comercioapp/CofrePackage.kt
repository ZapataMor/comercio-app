package com.comercioapp

import android.database.sqlite.SQLiteDatabase
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager
import java.security.GeneralSecurityException
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Cifra lo que no debe quedar legible en el teléfono: la sesión y el token de
 * confianza (src/almacenSeguro.ts). AES-256-GCM con una llave del Android
 * Keystore: la llave nunca sale de ahí, así que copiar los archivos de la app
 * (un teléfono con root) no sirve para entrar a la cuenta.
 *
 * `clave` es el nombre con que se guarda: lo cifrado para una no abre en otra.
 */
class CofreModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName() = "Cofre"

  @ReactMethod
  fun cifrar(clave: String, texto: String, promise: Promise) {
    try {
      val cifrado = try {
        cifrarCon(llave(), clave, texto)
      } catch (e: GeneralSecurityException) {
        // La llave quedó inservible (pasa en algunos teléfonos tras actualizar): se hace otra.
        almacen().deleteEntry(ALIAS)
        cifrarCon(llave(), clave, texto)
      }
      promise.resolve(cifrado)
    } catch (e: Exception) {
      promise.reject("error", "No se pudo cifrar", e)
    }
  }

  @ReactMethod
  fun descifrar(clave: String, cifrado: String, promise: Promise) {
    try {
      val datos = Base64.decode(cifrado, Base64.NO_WRAP)
      val llave = almacen().getKey(ALIAS, null) as? SecretKey ?: throw GeneralSecurityException("Sin llave")
      val cipher = Cipher.getInstance(TRANSFORMACION)
      cipher.init(Cipher.DECRYPT_MODE, llave, GCMParameterSpec(128, datos, 0, LARGO_IV))
      cipher.updateAAD(clave.toByteArray())
      promise.resolve(String(cipher.doFinal(datos, LARGO_IV, datos.size - LARGO_IV)))
    } catch (e: Exception) {
      promise.reject("error", "No se pudo descifrar", e)
    }
  }

  /**
   * SQLite no borra de verdad lo que reemplaza: la sesión sin cifrar de antes
   * seguía legible dentro del archivo de AsyncStorage. VACUUM lo rehace solo
   * con lo vigente y el checkpoint vacía el registro de cambios.
   */
  @ReactMethod
  fun limpiarRestos(promise: Promise) {
    try {
      val ruta = context.getDatabasePath("AsyncStorage").path
      val opciones = SQLiteDatabase.OPEN_READWRITE or SQLiteDatabase.ENABLE_WRITE_AHEAD_LOGGING
      SQLiteDatabase.openDatabase(ruta, null, opciones).use { db ->
        db.execSQL("VACUUM")
        val ocupada = db.rawQuery("PRAGMA wal_checkpoint(TRUNCATE)", null).use { !it.moveToFirst() || it.getInt(0) != 0 }
        if (ocupada) throw IllegalStateException("La base estaba en uso")
      }
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("error", "No se pudo limpiar", e)
    }
  }

  private fun cifrarCon(llave: SecretKey, clave: String, texto: String): String {
    val cipher = Cipher.getInstance(TRANSFORMACION)
    // El Keystore pone un IV nuevo cada vez; va adelante de lo cifrado.
    cipher.init(Cipher.ENCRYPT_MODE, llave)
    cipher.updateAAD(clave.toByteArray())
    return Base64.encodeToString(cipher.iv + cipher.doFinal(texto.toByteArray()), Base64.NO_WRAP)
  }

  private fun almacen(): KeyStore = KeyStore.getInstance(PROVEEDOR).apply { load(null) }

  private fun llave(): SecretKey =
    almacen().getKey(ALIAS, null) as? SecretKey
      ?: KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, PROVEEDOR).run {
        init(
          KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build(),
        )
        generateKey()
      }

  private companion object {
    const val PROVEEDOR = "AndroidKeyStore"
    const val ALIAS = "vitrina.sesion"
    const val TRANSFORMACION = "AES/GCM/NoPadding"
    const val LARGO_IV = 12
  }
}

class CofrePackage : ReactPackage {
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> = listOf(CofreModule(context))

  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
