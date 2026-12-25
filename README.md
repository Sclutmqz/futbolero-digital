# Futbolero Digital — Fase 1: invitaciones y datos

## Incluye
- `index.html`: conserva el prototipo visual aprobado; agrega acceso, registro con invitación y administración básica.
- `apps-script/Code.gs`: servidor de autenticación, invitaciones, usuarios y creación de hojas.
- `apps-script/Bridge.html`: puente entre GitHub Pages y `google.script.run` (evita depender de CORS de Apps Script).

**Estado:** código preparado y sintaxis JavaScript verificada. No está publicado ni probado de extremo a extremo con una cuenta de Google real. Las jornadas, equipos, escudos y picks del HTML siguen siendo una demostración visual; NO son todavía datos compartidos. El servidor de fase 1 no guarda picks ni calcula puntuaciones.

## 1. Crear la base de datos
1. Entra a https://script.google.com y crea un proyecto nuevo `Futbolero Digital API`.
2. Pega el contenido de `apps-script/Code.gs` en `Code.gs`.
3. Crea un archivo HTML llamado exactamente `Bridge` y pega `apps-script/Bridge.html`.
4. En el desplegable de funciones, elige `setupDatabase` y pulsa **Ejecutar**. Autoriza los permisos. Esta función crea una hoja de cálculo con 14 pestañas y registra su ID en Script Properties. Abre el registro de ejecución para obtener la URL de la hoja.
5. Ve a **Configuración del proyecto → Propiedades de secuencia de comandos** y agrega `BOOTSTRAP_EMAIL` (tu correo) y `BOOTSTRAP_PASSWORD` (contraseña nueva de 12+ caracteres). **No pongas estas credenciales en GitHub ni en archivos del proyecto.**
6. En el desplegable de funciones, ejecuta `bootstrapAdmin` una sola vez. El script elimina `BOOTSTRAP_PASSWORD` después de crear la cuenta. Borra también `BOOTSTRAP_EMAIL` si lo deseas.

## 2. Configurar la comunicación segura con GitHub
1. En `apps-script/Bridge.html`, sustituye `https://REEMPLAZA_USUARIO.github.io` por el origen real de tu GitHub Pages, por ejemplo `https://sclutmqz.github.io`. **Sin barra final ni ruta de repositorio**. Si usas dominio propio, usa ese origen.
2. En Apps Script, **Implementar → Nueva implementación → Aplicación web**.
3. Configura **Ejecutar como: Yo** y **Quién tiene acceso: Cualquier usuario**. Esto permite que visitantes sin sesión de Google creen cuentas mediante invitación. Los permisos se verifican en `Code.gs`.
4. Copia la URL terminada en `/exec`.
5. En `index.html`, reemplaza `PEGA_AQUI_URL_WEB_APP_APPS_SCRIPT` por esa URL. Es una URL pública, no una contraseña.
6. Sube `index.html` al repositorio de GitHub Pages, en la raíz de la rama `main`. Activa **Settings → Pages → Deploy from a branch → main / (root)**.
7. Al cambiar `Code.gs` o `Bridge.html`, crea una nueva versión de la implementación de Apps Script: **Implementar → Administrar implementaciones → Editar → Versión nueva**.

## 3. Primera prueba
1. Abre la web publicada en GitHub Pages. Pulsa **ACCESO PRIVADO**.
2. Inicia sesión con el correo y contraseña del administrador.
3. En **Invitaciones**, genera un código de un uso y cópialo inmediatamente (solo se muestra una vez).
4. En una ventana privada, abre la misma web, elige **TENGO INVITACIÓN** y registra un usuario con nombre, correo, contraseña de 12+ caracteres y código.
5. Inicia sesión con el nuevo usuario. Desde el administrador, comprueba que aparece en la lista de participantes.
6. Prueba revocar una invitación y desactivar un participante.

## 4. Hojas creadas
`Config`, `Users`, `Invitations`, `Sessions`, `Tournaments`, `Teams`, `Rounds`, `Matches`, `Predictions`, `PlayoffSeries`, `AdvancementPicks`, `ScoreEvents`, `Champions`, `AuditLog`.

## Seguridad y límites actuales
- Las contraseñas se almacenan como hashes con sal e iteraciones SHA-256, no en texto claro. Este esquema es de MVP; antes de abrir a muchos usuarios conviene migrar a un algoritmo de derivación estándar más robusto o identidad administrada.
- Los códigos de invitación y tokens de sesión se almacenan como hashes. Los tokens se mantienen en `sessionStorage` del navegador.
- Las cuentas se bloquean temporalmente tras intentos fallidos; Apps Script tiene cuotas de ejecución y no sustituye una infraestructura de identidad especializada.
- `ALLOWALL` permite incrustar la página del puente; el puente valida el origen del mensaje y el servidor valida sesión y rol. **No cambies el origen permitido por `*`.**
- No subas la hoja de cálculo, credenciales, tokens o secretos al repositorio.
- En esta fase NO existe un motor de picks multiusuario, bloqueo por kickoff ni puntos. Las reglas aprobadas siguen especificadas para las siguientes fases.
- Antes de abrir al público: pruebas funcionales, revisión de seguridad, respaldo de la hoja y monitoreo de cuotas.
