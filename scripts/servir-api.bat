@echo off
setlocal
rem Solo este servidor usa OPcache. PHP comprueba los cambios en cada peticion.
rem artisan serve crea otro proceso PHP que no hereda las opciones -d.
pushd "%~dp0..\backend\public" || exit /b 1
set "OPCACHE="
php -r "exit(extension_loaded('Zend OPcache') ? 0 : 1);"
if errorlevel 1 (
    php -d zend_extension=opcache -r "exit(extension_loaded('Zend OPcache') ? 0 : 1);" >nul 2>&1
    if not errorlevel 1 set "OPCACHE=-d zend_extension=opcache"
)
php %OPCACHE% -d opcache.enable_cli=1 -d opcache.validate_timestamps=1 -d opcache.revalidate_freq=0 -S %1 ..\vendor\laravel\framework\src\Illuminate\Foundation\resources\server.php
popd
