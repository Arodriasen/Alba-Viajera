# Alba Viajera

App web (PWA) para organizar los viajes en familia desde el móvil: plan de cada día, reservas, alojamientos y
trayectos, gastos, diario y álbum, el tiempo, frases útiles, conversor de moneda y avisos cuando una reserva sale a la
venta. Los cambios se sincronizan entre los móviles de quienes viajan. Se instala en el
iPhone desde Safari con «Añadir a pantalla de inicio».

React + Vite + TypeScript, en Cloudflare: Pages y Pages Functions para la app y la API, D1 como base de datos,
Cloudflare Access para entrar con el correo, Workers AI y un Worker aparte para los avisos. Todo en planes gratuitos,
sin tarjeta.

## Usarla con tu propia cuenta

Este repositorio solo tiene el código: no trae ningún dato, clave ni acceso a las cuentas del autor. Los nombres e
identificadores que hay en `wrangler.toml`, `avisos/wrangler.toml` y `package.json` son los del autor: con ellos no se
puede entrar a nada, solo te darán error hasta que pongas los tuyos.

1. **Tu cuenta de Cloudflare.** Instala Node.js y entra con `npx wrangler login`.
2. **Tu base de datos.** `npx wrangler d1 create albaviajera` y copia el `database_id` que imprime en `wrangler.toml` y
   en `avisos/wrangler.toml`, en lugar del que hay.
3. **Tu proyecto.** El nombre `albaviajera` ya está cogido: elige otro y cámbialo en `wrangler.toml` (`name`), en
   `package.json` (script `deploy`), en `scripts/claves-avisos.mjs` (`--project-name`) y en
   `server/avisosClaves.ts` (`CONTACTO_VAPID`, la dirección de tu app).
4. **Publicar:**
   ```bash
   npm install
   npm run db:migrar                                        # crea las tablas en tu D1
   npx wrangler pages project create <tu-proyecto> --production-branch main
   npm run deploy
   ```
   Hasta el paso 5 la API responde «Sin acceso» a todo. Es a propósito: sin Access no deja pasar a nadie.
5. **Quién puede entrar (Cloudflare Access).** En el panel de Cloudflare, en tu proyecto de Pages, activa la política de
   acceso (*Settings → General → Enable access policy*). En Zero Trust, pon una regla **Emails** con los correos que
   pueden entrar e inicio de sesión con código por email (*One-time PIN*). Luego dale a la API los datos de esa
   aplicación de Access y vuelve a publicar:
   ```bash
   npx wrangler pages secret put ACCESS_TEAM_DOMAIN --project-name <tu-proyecto>   # https://<equipo>.cloudflareaccess.com
   npx wrangler pages secret put ACCESS_AUD --project-name <tu-proyecto>           # el AUD Tag de la aplicación
   npm run deploy
   ```
6. **Avisos en el móvil (opcional).** Crean un Worker aparte y tus propias claves de avisos (VAPID), que sustituyen a
   las del autor:
   ```bash
   npm run deploy:avisos
   npm run avisos:claves      # la pública queda en los wrangler.toml; la privada, como secreto en tu cuenta
   npm run deploy:avisos
   npm run deploy
   ```

[CHULETA.md](CHULETA.md) tiene los mismos pasos con más detalle (está escrita para el proyecto del autor: cambia los
nombres por los tuyos).

**En local** no hace falta Access: crea un archivo `.dev.vars` con `ACCESS_DESACTIVADO=1`, y luego `npm run build`,
`npm run db:migrar:local` y `npm run dev:api` (http://localhost:8791). Tests: `npm test`.

## Licencia

[PolyForm Noncommercial 1.0.0](LICENSE.md): puedes usar, estudiar, modificar y compartir este código para fines **no
comerciales** (uso personal, estudio, aficiones, o en organizaciones sin ánimo de lucro, educativas o públicas),
manteniendo el aviso de copyright. **No se permite usarlo para ganar dinero** (venderlo, cobrar por él o usarlo en un
producto o servicio comercial). Para un uso comercial, pide permiso al autor.
