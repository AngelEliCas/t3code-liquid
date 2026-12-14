# Xcode Cloud para Grace Code

`apps/mobile/ios` se versiona en este fork porque Xcode Cloud necesita un proyecto
Xcode dentro del repositorio. El proyecto se genera con Expo Prebuild para la
variante `production` (Grace Code / `com.angelelizalde.finanzas`).

El resto de variantes (`development`, `preview`) siguen usando EAS o builds
locales; no se versionan.

## Workflow en App Store Connect

Al conectar el repositorio a Xcode Cloud, crea un workflow con estos valores:

- Workspace: `apps/mobile/ios/GraceCode.xcworkspace`
- Scheme: `GraceCode`
- Xcode: 27.1 o superior (el proyecto usa el icono de Icon Composer y el SDK de iOS 27)
- Inicio: manual (para no compilar en cada push)
- Acción: `Archive - iOS`
- Distribución: `TestFlight and App Store` (App Store Connect)
- Post-action: distribuir al grupo interno de TestFlight
- Firma: automática, equipo `PCFTD86URW`

Variables de entorno del workflow (opcionales; los scripts ya fijan la variante):

- `APP_VARIANT=production`
- `T3CODE_MOBILE_VERSION=3.0.0` (solo si quieres cambiar la versión de marketing)

Las variables que forman parte de la configuración nativa (`updates`, Clerk,
iconos, extensiones, App Group) se aplican al ejecutar Prebuild, no al vuelo en
Xcode Cloud. Si cambias alguna, regenera `ios` y haz commit.

## Requisitos en Apple Developer

Antes del primer archive, el equipo debe tener:

- La app `com.angelelizalde.finanzas` creada en App Store Connect.
- App IDs para la app y sus extensiones:
  - `com.angelelizalde.finanzas`
  - `com.angelelizalde.finanzas.widgets`
- App Group `group.com.angelelizalde.finanzas` asignado a los dos App IDs.
- Capacidades en el App ID principal: Push Notifications, Sign in with Apple,
  App Groups y Associated Domains.

La extensión para compartir (`expo-sharing`) está apagada en `app.config.ts`
(`enabled: false`), así que el proyecto no la incluye. Si la vuelves a activar,
crea también el App ID `com.angelelizalde.finanzas.sharing` con el mismo App
Group y regenera el proyecto.

Xcode Cloud gestiona los certificados y perfiles automáticamente cuando la
distribución es App Store Connect. Al habilitar el workflow, Xcode agrega
`GraceCode.xcodeproj/xcshareddata/xcodecloud/manifest.json`; ese archivo forma
parte de la configuración del producto, no del build.

## Versión de las actualizaciones OTA

`runtimeVersion` usa la versión de la app (`3.0.0`), no el fingerprint. Una
actualización OTA publicada para `3.0.0` llega a todos los builds `3.0.0`, así
que cualquier cambio nativo (dependencias, plugins, `app.config.ts`) necesita
subir `T3CODE_MOBILE_VERSION` antes de publicar actualizaciones.

## Scripts

Xcode Cloud ejecuta los scripts de `ios/ci_scripts` en este orden:

- `ci_post_clone.sh` instala Node 24 y pnpm 12.26.0, ejecuta
  `pnpm install --frozen-lockfile`, escribe `ios/.xcode.env.local` (nodo,
  variante production y versión) y ejecuta `pod install`.
- `ci_pre_xcodebuild.sh` ajusta el build number a `CI_BUILD_NUMBER`, la versión
  de marketing a `T3CODE_MOBILE_VERSION` y valida que el archive sea `Release`
  para `iphoneos` con el bundle ID y equipo correctos.
- `ci_post_xcodebuild.sh` verifica que el export firmado para App Store Connect
  use `Apple Distribution`, el equipo `PCFTD86URW`, el bundle ID principal y
  extensiones dentro de `com.angelelizalde.finanzas.*`.

No hay secretos de firma en el repositorio. Si más adelante se cambia a firma
manual, los P12 y perfiles deben vivir como variables secretas de Xcode Cloud.

## Regenerar el proyecto nativo

Después de cambiar `app.config.ts`, plugins o dependencias nativas:

```bash
cd /root/t3code-liquid/apps/mobile
vp run ios:prebuild
```

En esta versión de Expo, `expo prebuild` limpia la carpeta `ios` por defecto.
El script `ios:prebuild` usa `--no-clean --no-install` para conservar el
workspace, los scripts de Xcode Cloud y el README, y para funcionar en Linux
sin CocoaPods. Si necesitas una regeneración completa, ejecuta
`expo prebuild --clean --platform ios` y restaura después:

```bash
git restore apps/mobile/ios/ci_scripts apps/mobile/ios/GraceCode.xcworkspace apps/mobile/ios/README.md
```

Revisa el diff de `apps/mobile/ios` y haz commit. En macOS, ejecuta
`cd apps/mobile/ios && pod install` para regenerar `Pods` y el workspace.

## Limitaciones

- Los builds de Xcode Cloud se configuran en App Store Connect; el repositorio
  solo aporta el proyecto, el scheme compartido y los scripts.
- Este VPS Linux puede generar el proyecto con Prebuild, pero no compilarlo ni
  ejecutar `pod install`. La primera compilación real se valida en Xcode Cloud.
- `Podfile.lock` no se versiona porque necesita CocoaPods en macOS. Xcode Cloud
  resuelve los pods en cada build.
