# Despliegue en Firebase App Hosting

La app Next.js de `app-next/` se despliega como backend `bolsa-cargas` de App Hosting en el proyecto `viajes-valles-scz`, con los datos en Cloud Firestore. La configuración ya está en el repositorio:

| Archivo | Qué define |
|---|---|
| `firebase.json` | Backend `bolsa-cargas` con `rootDir: app-next`, reglas e índices de Firestore, emulador local. |
| `.firebaserc` | Proyecto por defecto `viajes-valles-scz`. |
| `firestore.rules` | Todo denegado para clientes. Solo el servidor escribe, con firebase-admin. |
| `firestore.indexes.json` | Vacío: las consultas usan a lo sumo un filtro de igualdad. |
| `app-next/apphosting.yaml` | 0 a 1 instancias, variables de entorno y secretos. |

## Qué hace cada quien

- **Lo hace el dueño de la cuenta, sin excepción:** activar la facturación (plan Blaze), escribir las claves en los secretos y conectar GitHub con Firebase. Nadie más debe tener ni teclear esas claves.
- **Lo demás** son comandos que se pueden copiar tal cual desde la raíz del repositorio.

## Pasos

### 1. Activar el plan Blaze (usuario)

App Hosting exige el plan Blaze. En la consola: https://console.firebase.google.com/project/viajes-valles-scz/usage/details → *Modificar plan* → Blaze. Conviene crear una alerta de presupuesto baja (por ejemplo, USD 5) en Google Cloud Billing.

### 2. Crear la base Firestore

Consola → *Firestore Database* → *Crear base de datos* → **modo nativo**, base `(default)`.

Región: elige la **misma región que el backend** (paso 4), porque cada pedido hace varias consultas seguidas y la latencia entre servidor y base pesa más que la del usuario. Con `us-central1` para ambos la demo responde bien desde Bolivia. `southamerica-east1` (São Paulo) está más cerca, pero solo conviene si App Hosting ofrece esa región al crear el backend. La región de Firestore no se puede cambiar después.

Luego, publica las reglas y los índices:

```bash
firebase deploy --only firestore:rules,firestore:indexes
```

### 3. Crear los secretos (usuario)

Cada comando pide el valor por teclado; lo escribe el usuario. La herramienta crea el secreto, ofrece dar acceso al backend y agregarlo a `apphosting.yaml` (ya está: los nombres coinciden, responde que no a agregarlo de nuevo):

```bash
firebase apphosting:secrets:set anthropic-api-key
firebase apphosting:secrets:set twilio-account-sid
firebase apphosting:secrets:set twilio-auth-token
```

Si se crean antes que el backend y luego falta el acceso, se concede con:

```bash
firebase apphosting:secrets:grantaccess anthropic-api-key,twilio-account-sid,twilio-auth-token --backend bolsa-cargas
```

Sin la clave de Anthropic la app sigue funcionando con el extractor por reglas. Sin Twilio queda el chat web.

### 4. Crear el backend

**Opción A, conectado a GitHub (recomendada; la conexión la autoriza el usuario).** Cada push a `main` despliega solo:

```bash
firebase apphosting:backends:create --backend bolsa-cargas --root-dir app-next
```

El asistente pide la región, la conexión con GitHub (abre el navegador para autorizar la app de Firebase), el repositorio y la rama (`main`). También se puede hacer desde la consola: *App Hosting* → *Comenzar* → directorio raíz `app-next`, ID del backend `bolsa-cargas`.

**Opción B, desde el código local, sin GitHub.** La herramienta `firebase` 15.x despliega App Hosting desde la carpeta local usando la sección `apphosting` de `firebase.json`:

```bash
firebase deploy --only apphosting
```

Si el backend no existe, lo ofrece crear. Para validar y construir sin desplegar: `firebase deploy --only apphosting --dry-run` (puede activar APIs del proyecto).

### 5. Completar `apphosting.yaml` y volver a desplegar

1. Copia la URL que muestra App Hosting (formato `https://bolsa-cargas--viajes-valles-scz.<region>.hosted.app`) en `URL_PUBLICA`.
2. Revisa `TWILIO_WHATSAPP_FROM` con el número del entorno de pruebas de tu consola de Twilio.
3. Haz commit y push (opción A) o `firebase deploy --only apphosting` (opción B).

### 6. Conectar WhatsApp

En la consola de Twilio → *Messaging* → *Try it out* → *WhatsApp sandbox settings*, pon en *When a message comes in*:

```
https://bolsa-cargas--viajes-valles-scz.<region>.hosted.app/api/webhooks/whatsapp
```

Método `POST`.

### 7. Probar

```bash
curl https://bolsa-cargas--viajes-valles-scz.<region>.hosted.app/api/salud
```

Debe responder con `"almacen": "firestore"` y `"extractor": "ia"` (o `"reglas"` si no hay clave). Después, envía un mensaje al número del entorno de pruebas y revisa que aparezca la carga en la pantalla del chofer y en la consola de Firestore (colecciones `productores`, `contactos`, `cargas`, `viajes`, `mensajes`).

Si algo falla: consola → *App Hosting* → `bolsa-cargas` → *Registros* (o Cloud Logging). Los errores típicos son un secreto sin acceso (`grantaccess`) o Firestore sin crear.

## Volver atrás

- Consola → *App Hosting* → `bolsa-cargas` → *Lanzamientos*: se puede volver a un lanzamiento anterior.
- Para la demo local, `ALMACEN=memoria` en `app-next/.env.local`: no usa la nube.

## Prueba local contra el emulador de Firestore

Requiere Java (11 o superior). Desde la raíz del repositorio:

```bash
firebase emulators:exec --only firestore --project demo-bolsa "cd app-next && npx vitest run src/lib/almacen/firestore.test.ts"
```

El proyecto `demo-bolsa` nunca toca la nube. Sin emulador, la prueba se salta sola.

## Costo esperado

Con 0 a 1 instancias, en reposo no hay instancias corriendo. Firestore y App Hosting tienen cuota gratuita diaria (lecturas, escrituras, tráfico) que cubre de sobra el volumen de la demo. Lo que sí cuesta es el modelo de lenguaje (tokens por mensaje, ver README) y, si se pasa de la cuota, Cloud Build por cada despliegue.
