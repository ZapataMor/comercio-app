// Módulos nativos propios de Vitrina en iOS. Son los mismos que en Android
// (android/app/src/main/java/com/comercioapp/), con el mismo nombre y la misma
// forma, para que el código de JavaScript no cambie:
//
//  • EnvironmentConfig: la URL del servidor con la que se compiló la app
//    (src/config.ts). En Android la pone el build «staging»; aquí sale de la
//    opción VITRINA_API_URL del proyecto de Xcode, que llega por Info.plist
//    (clave VitrinaApiUrl). Vacía = la de siempre (Metro → localhost:8000;
//    Release → API_URL_PRODUCCION). Ver MAC.md en la raíz del repo.
//  • Portapapeles: copiar texto (el número de Nequi o la llave del negocio).
//
// «Entrar con Google» (GoogleAcceso) todavía no existe en iOS: el botón no
// aparece (src/google.ts).

#import <React/RCTBridgeModule.h>
#import <UIKit/UIKit.h>

@interface EnvironmentConfig : NSObject <RCTBridgeModule>
@end

@implementation EnvironmentConfig

RCT_EXPORT_MODULE(EnvironmentConfig)

+ (BOOL)requiresMainQueueSetup
{
  return NO;
}

- (NSDictionary *)constantsToExport
{
  NSString *url = [[NSBundle mainBundle] objectForInfoDictionaryKey:@"VitrinaApiUrl"];
  url = [url stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceAndNewlineCharacterSet]];
  // Si nadie definió VITRINA_API_URL, Xcode deja el texto vacío (o, en una
  // compilación rara, la variable sin reemplazar): en ambos casos, nada.
  if (url.length == 0 || [url hasPrefix:@"$("]) {
    url = @"";
  }
  return @{@"apiUrl" : url};
}

@end

@interface Portapapeles : NSObject <RCTBridgeModule>
@end

@implementation Portapapeles

RCT_EXPORT_MODULE(Portapapeles)

+ (BOOL)requiresMainQueueSetup
{
  return NO;
}

// UIPasteboard se usa desde el hilo principal.
- (dispatch_queue_t)methodQueue
{
  return dispatch_get_main_queue();
}

RCT_EXPORT_METHOD(copiar : (NSString *)texto resolve : (RCTPromiseResolveBlock)resolve reject : (RCTPromiseRejectBlock)reject)
{
  [UIPasteboard generalPasteboard].string = texto ?: @"";
  resolve(nil);
}

@end
