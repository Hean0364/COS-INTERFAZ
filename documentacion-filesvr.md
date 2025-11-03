# Informe ejecutivo – Infraestructura de impresión y servidor de archivos

## 1. Resumen ejecutivo

Se propone complementar el servidor de impresión actual (`printsrv`, Debian + CUPS) con un **servidor de archivos dedicado** (`filesrv`, Debian) para almacenar temporalmente los documentos impresos y permitir su consulta exclusiva por el administrador durante 30 días, con borrado automático posterior.

---

## 2. Situación actual

- Servidor de impresión `printsrv`:
  - Sistema operativo: Debian (VM).
  - Servicios: CUPS, nginx (+ framework web), UFW, SNMP.
- Flujo actual:
  - El usuario envía el archivo a imprimir.
  - `printsrv` lo recibe por LAN y lo envía a la impresora Epson L3250 mediante CUPS.
- Se requiere:
  - Guardar una copia de los archivos impresos.
  - Mostrar al administrador un historial con opción de descargar el documento.

---

## 3. Objetivo

Implementar una solución donde:

1. Los archivos enviados a imprimir se almacenen en un **servidor de archivos separado**.
2. El **administrador** pueda:
   - Ver el listado de trabajos impresos.
   - Descargar el PDF correspondiente.
3. Los archivos y registros se conserven **30 días**, con **borrado automático**.

---

## 4. Arquitectura propuesta

### Componentes

- **`printsrv` (servidor de impresión)**
  - Mantiene CUPS y la interfaz web de administración.
  - Gestiona la lógica de impresión y consulta de historial.
- **`filesrv` (servidor de archivos)**
  - Nueva VM con Debian.
  - Almacena los documentos impresos.

### Comunicación entre servidores

- Protocolo recomendado: **NFSv4** (Linux ↔ Linux, eficiente y simple).
- `filesrv` exporta el directorio:
  - `/srv/impresiones`
- `printsrv` lo monta como:
  - `/mnt/impresiones`
- Desde la perspectiva de las aplicaciones en `printsrv`, la ruta es local, aunque reside en `filesrv`.

---

## 5. Flujo de trabajo de documentos

1. El usuario envía un archivo a imprimir.
2. `printsrv` procesa el trabajo con CUPS y, además:
   - Copia el archivo a `/mnt/impresiones` (directorio servido por `filesrv`).
   - Registra el trabajo en una **BD** (MySQL/Postgres u otra) con, al menos:
     - `id_job`, `usuario`, `fecha_hora`, `nombre_archivo`, `ruta_archivo`, `páginas`, `estado`.
3. La **interfaz web de administración** (en `printsrv`):
   - Lee la BD y muestra la tabla de trabajos impresos.
   - Al hacer clic en un documento, utiliza `ruta_archivo` para leer el PDF desde `/mnt/impresiones` y lo envía como descarga.
4. Solo el **usuario administrador** autenticado puede acceder a esta tabla y descargar documentos.

---

## 6. Organización de almacenamiento

Ejemplo de estructura en `filesrv` (visible como `/mnt/impresiones` en `printsrv`):

```text
/mnt/impresiones/
  └── AAAA/
      └── MM/
          └── DD/
              └── job_<idcups>_<usuario>.pdf
