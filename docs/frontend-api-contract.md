# Frontend API Contract

El dashboard espera consumir los servicios REST que se listan a continuacion.  
La URL base por defecto es `/api`, pero puede sobreescribirse definiendo `window.PRINTSVR_API_BASE` antes de cargar `dashboard.js`.

> **Convenciones**  
> - Todas las respuestas deben usar `Content-Type: application/json`.  
> - Las claves se documentan en `camelCase`; se admiten equivalentes en `snake_case` (ej. `totalPages` o `total_pages`).  
> - Las fechas se recomiendan en ISO 8601 (`YYYY-MM-DDTHH:MM:SSZ`).  
> - Cuando un campo no exista, el frontend aplica valores por defecto o calculados.

---

## 1. `GET /summary`

Resumen global para las tarjetas principales.

```json
{
  "totalPages": 17733,
  "totalJobs": 7,
  "activePrinters": 2,
  "totalUsers": 4
}
```

- `totalPages` (number, requerido): suma del contador de paginas de todas las colas.  
- `totalJobs` (number, requerido): numero total de trabajos registrados.  
- `activePrinters` (number, opcional): impresoras con estado `online`, `idle` o `printing`. Si falta se calcula.  
- `totalUsers` (number, opcional): cantidad de usuarios unicos. Si falta se calcula.

Si el endpoint no esta disponible el frontend construye este resumen a partir de `/printers`.

---

## 2. `GET /printers`

Lista de impresoras con sus metricas, uso por usuario y ultimos trabajos.  
Se acepta respuesta directa como arreglo o envuelta en `{ "printers": [...] }`.

```json
[
  {
    "id": "L3250",
    "name": "Epson L3250",
    "ip": "192.168.50.10",
    "status": "online",
    "pageCount": 4521,
    "usersUsage": {
      "rodrigo": 210,
      "heber": 120,
      "admin": 70
    },
    "jobs": [
      {
        "id": 6121,
        "printerId": "L3250",
        "printerName": "Epson L3250",
        "user": "rodrigo",
        "doc": "Contrato_2025.pdf",
        "pages": 12,
        "date": "2025-10-30T14:22:00Z"
      }
    ]
  }
]
```

Campo | Tipo | Descripcion
----- | ---- | -----------
`id` | string | Identificador estable de la impresora (requerido).
`name` | string | Nombre mostrado en UI (requerido).
`ip` | string | Direccion IP o FQDN (opcional, se muestra tal cual).
`status` | string | `online`, `offline`, `printing`, `idle` o `error`. Otros valores se etiquetan como "Desconocido".
`pageCount` | number | Contador total de paginas (requerido).
`usersUsage` | objeto | Clave = usuario, valor = paginas impresas (requerido, permite valores vacios).
`jobs` | array | Lista de los trabajos mas recientes asociados a la impresora (opcional).

Detalles de `jobs`:
- `id` (string/number, requerido).  
- `printerId` y `printerName` (opcionales pero recomendados; si faltan se rellenan desde la impresora padre).  
- `user` (string, requerido).  
- `doc` (string, opcional, mostrado en tabla).  
- `pages` (number, opcional, por defecto `0`).  
- `date` (string ISO 8601 o equivalente; si no es valido se renderiza el texto recibido).

---

## 3. `GET /jobs`

Historial paginado de trabajos del servidor.  
El frontend consulta inicialmente `GET /jobs?limit=200`. Se aceptan filtros extra (`printer_id`, `user`, `q`, `offset/skip`), que se envian sin modificar cuando el backend los soporta.

Respuesta esperada:

```json
{
  "total": 120,
  "skip": 0,
  "limit": 200,
  "jobs": [
    {
      "id": 6201,
      "printerId": "M404dn",
      "printer": "HP LaserJet M404dn",
      "user": "heber",
      "doc": "Plan_Estrategico.docx",
      "pages": 6,
      "date": "2025-10-30T16:40:00Z"
    }
  ]
}
```

- `total` (number, opcional): total de coincidencias (se usa para paginacion futura).  
- `skip` (number, opcional).  
- `limit` (number, opcional).  
- `jobs` (array, requerido): se normaliza igual que en `/printers`.

Si el endpoint falla se reutiliza la informacion embebida en `/printers`.

---

## 4. `GET /users`

Lista de usuarios disponibles para los filtros de cuotas.  
Puede ser un arreglo de cadenas o de objetos que incluyan `username`.

```json
[
  "admin",
  "heber",
  "rodrigo"
]
```

o

```json
[
  { "username": "admin" },
  { "username": "heber" }
]
```

Cuando este endpoint no existe, los usuarios se derivan de `usersUsage` en `/printers`.

---

## 5. `GET /users/{username}/quota`

Detalle de cuota del usuario. Se pueden incluir filtros adicionales:

- `printer_id` (string, opcional): devuelve la cuota especifica para una impresora.

Respuesta:

```json
{
  "username": "rodrigo",
  "pagesPrinted": 362,
  "quotaLimit": 500,
  "quotaRemaining": 138,
  "periodStart": "2025-10-27T00:00:00Z",
  "periodEnd": "2025-11-03T00:00:00Z"
}
```

Campo | Tipo | Descripcion
----- | ---- | -----------
`username` | string | Usuario consultado (requerido).
`pagesPrinted` | number | Paginas consumidas en el periodo activo (requerido).
`quotaLimit` | number | Limite de paginas. Si es `0` o falta, el frontend asume "sin limite".
`quotaRemaining` | number | Paginas disponibles. Si falta se recalcula como `quotaLimit - pagesPrinted`.
`periodStart`, `periodEnd` | string (ISO) | Limites del periodo de cuota (opcionales).

Cuando la API no provee cuotas, el dashboard muestra un estimado a partir de los contadores disponibles.

---

## 6. Estados de conexion que expone la UI

El elemento superior de estado (`#connection-status`) cambia segun el resultado de las llamadas:

Estado | Significado
------ | -----------
`idle` | UI lista pero sin solicitar datos.
`loading` | Se esta contactando la API.
`connected` | API disponible y datos cargados correctamente.
`fallback` | API fallida; se muestran datos locales (mock).
`error` | No hay datos disponibles ni API accesible.

---

## 7. Consideraciones adicionales

1. **Timeouts**: cada solicitud usa un timeout de 8 segundos; si expira se activa el modo mock.  
2. **Sanitizacion**: los textos entregados (nombres de usuario, documentos, etc.) se renderizan escapados para evitar inyecciones.  
3. **Paginas y fechas**: valores no numericos se convierten a `0`; fechas no parseables se muestran exactamente como llegaron.  
4. **Actualizacion manual**: el boton "Actualizar" del dashboard reutiliza estos endpoints; no se requieren rutas adicionales.  
5. **Datos opcionales**: si el backend desea reducir llamadas, puede incluir en `/printers` la misma informacion que `/summary` y `/jobs`; el frontend la reutilizara automaticamente.

Este documento define el contrato minimo para integrar el frontend con un backend FastAPI (u otro framework) sin necesidad de modificar el JavaScript.
