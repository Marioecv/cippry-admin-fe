# CIPPRY Admin — Geo (back-office)

Back-office **independiente** del FE público de CIPPRY, exclusivo para
ingenieros/superusers. Autenticación **WebAuthn/FIDO2 nivel NIST AAL3**
(Windows Hello / Touch ID / llaves FIDO2). No comparte login ni stores con el
FE público.

## Stack

- **Next.js (App Router) + React + TypeScript**
- **TailwindCSS v4** + componentes estilo **shadcn/ui** + **lucide-react**
- **@tanstack/react-query** para data-fetching/cache
- **@simplewebauthn/browser** para las ceremonias WebAuthn

> Nota: el prompt original pedía Vite + react-router-dom. Este repo ya estaba
> inicializado con Next.js, y se decidió mantener Next.js. El ruteo usa el App
> Router de Next.js en lugar de react-router-dom; el resto del stack se respeta.

## Proxy de API (Next.js rewrites)

No se requiere `NEXT_PUBLIC_API_BASE_URL`. Todas las peticiones al backend se
proxean a través de Next.js via `rewrites` en `next.config.ts`:

```
/api/:path*  →  https://admin-be.cippry.cl/:path*
```

Esto evita problemas de CORS (el navegador solo habla con el mismo origen) y
permite usar `compress: false` para habilitar streaming. El origen del backend
se toma de la variable `BACKEND_URL` (default `https://admin-be.cippry.cl`),
así que para apuntar a un backend local basta con
`BACKEND_URL=http://localhost:5001 npm run dev`.

> Los `rewrites` se evalúan **en build time**, por lo que en el contenedor
> `BACKEND_URL` se fija con `--build-arg`, no como variable de runtime.

### WebAuthn requiere contexto seguro

WebAuthn **solo funciona sobre HTTPS** o en `http://localhost`. En desarrollo usa
`http://localhost:3000`. En producción sirve la app por HTTPS y asegúrate de que
el `rpId`/origin del backend coincidan con el dominio.

## Puesta en marcha

```bash
npm install
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000).

## Despliegue en Cloud Run

La app se construye con `output: "standalone"` y se empaqueta en el
`Dockerfile` (multi-stage, `node:22-alpine`, usuario no-root, escucha en
`$PORT`/`0.0.0.0`).

```bash
# Build local y prueba
docker build -t cippry-admin-fe .
docker run --rm -p 8080:8080 cippry-admin-fe

# Build en Cloud Build + deploy (proyecto concise-volt-438600-r8)
IMAGE=us-central1-docker.pkg.dev/concise-volt-438600-r8/cippry/cippry-admin-fe
gcloud builds submit --tag $IMAGE
gcloud run deploy cippry-admin-fe \
  --image $IMAGE \
  --region us-central1 \
  --allow-unauthenticated \
  --port 8080 \
  --memory 512Mi \
  --cpu 1
```

El repo de Artifact Registry se crea una vez con:

```bash
gcloud artifacts repositories create cippry \
  --repository-format=docker --location=us-central1
```

Para apuntar a otro backend hay que rebuildear con el build arg (los rewrites
son build-time):

```bash
docker build --build-arg BACKEND_URL=https://staging-be.cippry.cl -t cippry-admin-fe .
```

Luego mapea el dominio (`admin.cippry.cl`) al servicio con
`gcloud run domain-mappings create` o vía load balancer; WebAuthn exige HTTPS y
que el `rpId` del backend coincida con ese dominio.

## Bootstrap del primer superuser

El backend NO se administra desde aquí para el primer usuario. El flujo es:

1. En el backend, ejecuta el script `create_cippry_admin` (provisto por el
   backend) para crear el primer **superuser**. El script emite un
   **`enrollment_token`** (válido 1 h).
2. Abre esta app en `/enroll?token=<enrollment_token>` (o pega el token en el
   campo) y registra el **primer autenticador** (Windows Hello / Touch ID /
   llave FIDO2) de ese equipo.
3. Ve a `/login` y pulsa **"Iniciar sesión con tu dispositivo"**. Al ser
   *usernameless*, el navegador mostrará el selector de passkey y pedirá
   biometría/PIN.
4. Ya autenticado como superuser, en la sección **Admins** puedes crear más
   admins/superusers; cada uno recibe su propio `enrollment_token` para
   enrolar su autenticador en `/enroll`.

> El backend **rechaza credenciales sincronizables** (passkeys en la nube). Debes
> usar un autenticador de plataforma ligado al dispositivo o una llave FIDO2.

## Modelo de sesión (AAL3)

- El `access_token` (JWT) se guarda **en memoria + `sessionStorage`** (nunca en
  `localStorage`) y se envía como `Authorization: Bearer <token>`.
- Expiración **absoluta a las 12 h** y por **inactividad a los 15 min**.
- Si un endpoint responde **401** con mensaje que contiene `reauthentication` /
  `inactive` / `expired`, se limpia el token y se redirige a `/login`.
- Roles `admin` y `superuser`. Todos los endpoints `/admin/geo/*` exigen
  **superuser** (403 si no). La UI se adapta según `/admin/me`.

## Estructura

```
src/
  app/
    layout.tsx            # Root + <Providers>
    page.tsx              # Redirección según sesión
    login/page.tsx        # Login WebAuthn usernameless
    enroll/page.tsx       # Enrolamiento con enrollment_token
    (protected)/
      layout.tsx          # Guardia de sesión + sidebar por rol
      countries/…         # CRUD countries
      admin-areas-1/…     # CRUD admin areas 1
      admin-areas-2/…     # CRUD admin areas 2
      municipalities/…    # CRUD municipalities
      places/…            # CRUD places (place_type enum)
      properties/…        # Revisión/moderación de propiedades (superuser)
      users/…             # Gestión de usuarios del servicio (superuser)
      admins/…            # Gestión de admins de la consola (superuser)
  components/
    providers.tsx         # react-query + Auth + Toaster
    ui/…                  # Primitivas estilo shadcn/ui
    geo/…                 # FkSelect + helpers de sección
  lib/
    api.ts                # Cliente HTTP central (proxy /api, interceptor 401/403)
    session.ts            # Store de token (memoria + sessionStorage)
    auth.tsx              # AuthProvider (timers 12h/15min, /me, logout)
    webauthn.ts           # Ceremonias login/registro
    geo.ts                # Endpoints geo + admins de consola + queryKeys
    console.ts            # Endpoints /admin/properties y /admin/users (servicio)
    hooks.ts              # Hooks de opciones (selects encadenados)
    form.ts               # Utilidades de formularios (diff PATCH, coords)
    types.ts              # Tipado de entidades y respuestas
```

## Notas de API

- Métodos por entidad: `GET` (listar/filtrar), `GET /:id`, `POST` (crear),
  `PATCH /:id` (actualización parcial: solo se envían los campos modificados).
  No hay `DELETE`.
- Manejo de errores: 409 (duplicado), 400 (validación), 403 (superuser
  requerido), 401 (re-login). Se muestran vía toasts.

## Consola de moderación (superuser)

- **Propiedades** (`/properties`): listado paginado `{items,page,page_size,total}`
  con filtros (`q`, `admin_status`, `user_id`, `type`, geo ids,
  `missing_geo`, `without_images`, `sort_by`, `order`). Detalle en
  `/properties/:id` con edición por whitelist, moderación
  (`PATCH /admin/properties/:id/moderation`) y resincronización
  (`POST /admin/properties/:id/reindex`). `under_review`/`hidden` quitan la
  propiedad del buscador de forma asíncrona.
- **Usuarios** (`/users`): listado paginado con filtros (`q`, `user_type`,
  booleanos `is_host`, `is_active`, `verified_*`, `gov_id_verified`). Detalle
  en `/users/:id` con edición por whitelist, suspensión/reactivación
  (`PATCH /admin/users/:id/status`) y listado de sus propiedades.
- Los administradores de la consola usan `GET/POST /admin/admins`.
  `POST /admin/users` es un alias legacy de "crear administrador" y **no** se
  usa para crear usuarios del servicio (no existe ese endpoint a propósito).
- Si los listados responden 500, falta aplicar la migración de columnas de
  moderación en el backend (no es bug del FE).

