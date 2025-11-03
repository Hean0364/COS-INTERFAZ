# Guía Técnica Completa: Servidor de Impresión en Debian 13 (Trixie) con CUPS, SNMP y Backend de Reportes

**Proyecto:** Servidor de Impresión debian-printsvr  
**Versión:** 2.0 (Actualizada para Debian 13 y PRINT-LAN)  
**Fecha:** Octubre 2025

---

## 📋 Contexto del Proyecto

Este documento proporciona una guía técnica detallada para implementar un servidor de impresión profesional en **Debian 13 (Trixie)** llamado **debian-printsvr**, cumpliendo con los requisitos de producción especificados.

### Información Actual del Sistema

- **VM:** debian-printsvr (UUID: `19da345e-d7c9-4a6a-91c4-4fd475af04c8`)
- **SO:** Debian GNU/Linux 13 (Trixie)
- **Kernel:** Linux 6.12.48+deb13-amd64
- **Red Producción:** PRINT-LAN (192.168.50.0/24)
- **IP VM (Bridge):** 192.168.50.50
- **IP VM (NAT):** 10.0.2.15 (desarrollo)

### Documentos Relacionados

Para información específica del proyecto, consulta:

- **`ARQUITECTURA-VM.md`** - Arquitectura completa y checklist de instalación
- **`informe-contextual-topologia.md`** - Topología de red PRINT-LAN y configuración del AP
- **`vm-current-state.md`** - Estado actual de la VM y servicios instalados
- **`README-LLM.md`** - Guía rápida para LLMs
- **`guides/configuracion-nat-bridge.md`** - Guía de configuración NAT/Bridge
- **`cmd-history.md`** - Comandos consolidados para instalación limpia

### Configuración de Red

**IMPORTANTE:** Este servidor opera en dos modos:

- **Modo NAT (Desarrollo):** 
  - IP: 10.0.2.15 (DHCP VirtualBox)
  - Acceso SSH: `ssh -p 2222 -i ~/.ssh/id_rsa_printsvr roderick@127.0.0.1`
  - Uso: Instalar paquetes, actualizar repos Git
  - Servicios: Solo SSH activo (CUPS/Nginx/SNMP pueden estar detenidos)

- **Modo Bridge (Producción):**
  - IP: 192.168.50.50 (DHCP con reserva en AP)
  - Acceso SSH: `ssh -i ~/.ssh/id_rsa_printsvr roderick@192.168.50.50`
  - Uso: Servicio de impresión a clientes
  - Servicios: Todos activos (CUPS, Nginx, SNMP, SSH)

**Nota:** Las configuraciones en este documento asumen modo **Bridge (Producción)** a menos que se indique lo contrario.

### ✅ Estado Actual Verificado (30/10/2025)

**Sistema Base:**
- ✅ VM en modo Bridge activo (IP: 192.168.50.50)
- ✅ Debian 13 (Trixie) instalado y actualizado
- ✅ SSH funcionando desde PRINT-LAN
- ✅ Todos los servicios base instalados y activos

**Paquetes Instalados:**
- ✅ CUPS 2.4.10 (activo, pero sin configuración de red)
- ✅ Nginx 1.26.3 (activo, sin configuración)
- ✅ SNMP 5.9.4 (activo, sin restricciones de red)
- ✅ Avahi-daemon (activo y habilitado)
- ✅ Python 3.13.5 + pip
- ✅ printer-driver-escpr
- ✅ cups-ipp-utils (ippeveprinter disponible)

**Entorno Python:**
- ✅ Entorno virtual creado: `/opt/printreports/venv`
- ✅ FastAPI 0.120.2 instalado
- ✅ Uvicorn 0.38.0 instalado
- ✅ pysnmp-lextudio 6.3.0 instalado

**Impresoras:**
- ⚠️ EPSON_L3250_Series configurada pero con URI incorrecta (`implicitclass://`)
- ❌ Impresora virtual NO creada (ippeveprinter no corriendo)

**Pendiente:**
- ❌ Configuración de CUPS para red (solo escucha localhost)
- ❌ Código del backend FastAPI (`main.py`, `page_log_parser.py`, `snmp_helper.py`)
- ❌ Servicio systemd para FastAPI
- ❌ Configuración de Nginx
- ❌ UFW activo y configurado (actualmente inactive)
- ❌ SNMP restringido a PRINT-LAN
- ❌ Usuario en grupo `lp` para leer logs
- ❌ page_log habilitado

**Ver detalles completos en:** `ARQUITECTURA-VM.md` - Checklist de Instalación

---

## 1. CUPS en Debian 13

### 1.1 Instalación de Paquetes

**Estado Actual:** ✅ **COMPLETADO** - Verificado 30/10/2025
- ✅ CUPS 2.4.10 instalado y activo
- ✅ cups-client, cups-bsd, cups-filters instalados
- ✅ printer-driver-escpr instalado
- ✅ cups-ipp-utils instalado (ippeveprinter disponible)
- ✅ avahi-daemon instalado, activo y habilitado

Según la documentación oficial de Debian, instale CUPS y componentes esenciales:[1][2][3]

```bash
sudo apt update
sudo apt upgrade -y
sudo apt install cups cups-client cups-bsd cups-filters printer-driver-escpr cups-ipp-utils avahi-daemon -y
```

**Nota:** Para este proyecto usamos `printer-driver-escpr` (Epson) en lugar de `printer-driver-gutenprint`. El paquete `cups-pdf` no está disponible en Debian 13. Se recomienda usar **ippeveprinter** (del paquete `cups-ipp-utils`) como alternativa moderna, o un backend personalizado. Ver sección 1.2 para detalles.

**Paquetes específicos:**
- `cups`: Servidor principal CUPS[3][1]
- `cups-client`: Utilidades de línea de comandos (lp, lpstat, lpadmin)[3]
- `cups-bsd`: Compatibilidad con comandos BSD (lpr, lpq, lprm)[4]
- `cups-filters`: Filtros para conversión de documentos[5]
- `printer-driver-escpr`: Drivers para impresoras Epson[16][17]
- `cups-ipp-utils`: Utilidades IPP, incluye `ippeveprinter` para impresoras virtuales[72]

Verifique el estado del servicio:

```bash
sudo systemctl status cups
sudo systemctl enable cups
sudo systemctl start cups
```

### 1.2 Impresora Virtual (Alternativas a CUPS-PDF)

**Nota:** El paquete `cups-pdf` no está disponible en Debian 13. Existen varias alternativas para crear impresoras virtuales que generen PDFs.

#### Opción 1: ippeveprinter (Recomendado) ⭐

**ippeveprinter** es la solución más moderna y recomendada. Crea una impresora IPP Everywhere que se anuncia automáticamente en la red vía mDNS y guarda trabajos directamente como PDFs.

**Instalación:**
```bash
sudo apt install cups-ipp-utils -y
```

**Crear impresora virtual PDF:**
```bash
# Crear directorio para PDFs generados
mkdir -p ~/PDF
chmod 755 ~/PDF

# Ejecutar ippeveprinter como servicio (en background)
ippeveprinter -d ~/PDF -k -f application/pdf "ImpresoraVirtual" &
```

**Integrar con CUPS (método recomendado para servidor):**
```bash
# Descubrir la impresora IPP creada por ippeveprinter
ippfind

# Agregar a CUPS usando lpadmin
sudo lpadmin -p ImpresoraVirtual \
  -v ipp://localhost:60000/ipp/print \
  -m everywhere \
  -L "Impresora Virtual" \
  -D "Impresora virtual PDF para pruebas" \
  -o printer-is-shared=true \
  -E
```

**Ventajas:**
- ✅ Estándar IPP Everywhere moderno
- ✅ Descubrimiento automático vía mDNS
- ✅ Compatible con todos los clientes CUPS
- ✅ Genera PDFs directamente
- ✅ Más confiable que `file://`

**Desventajas:**
- Requiere ejecutar `ippeveprinter` como proceso persistente
- Necesita configuración de servicio systemd para producción

#### Opción 2: Backend Personalizado (Para casos avanzados)

Para mayor control, puede crear un backend personalizado que escriba a archivos:

**Crear backend `/usr/lib/cups/backend/tofile`:**
```bash
sudo nano /usr/lib/cups/backend/tofile
```

Contenido:
```bash
#!/bin/bash
set -x

# Device discovery output
if test "$#" = "0"; then
    echo 'direct tofile:/var/spool/cups-pdf/demo/output "PDF Printer" "/var/spool/cups-pdf/demo/output"'
    exit 0
fi

# Handle input from file or stdin
test -n "$6" && exec <"$6"

# Write to output file
OUTPUT_DIR="/var/spool/cups-pdf/demo"
mkdir -p "$OUTPUT_DIR"
OUTPUT_FILE="$OUTPUT_DIR/printjob_$(date +%Y%m%d_%H%M%S).ps"

echo "INFO: Guardando trabajo en $OUTPUT_FILE" 1>&2
if cat - > "$OUTPUT_FILE"; then
    echo "INFO: Trabajo guardado exitosamente" 1>&2
    exit 0
else
    echo "ERROR: Error al guardar trabajo" 1>&2
    exit 1
fi
```

**Configurar permisos:**
```bash
sudo chmod 755 /usr/lib/cups/backend/tofile
sudo chown root:root /usr/lib/cups/backend/tofile
sudo mkdir -p /var/spool/cups-pdf/demo
sudo chmod 1777 /var/spool/cups-pdf/demo
```

**Crear cola:**
```bash
sudo lpadmin -p ImpresoraVirtual \
  -v tofile:/var/spool/cups-pdf/demo/output \
  -m raw \
  -L "Impresora Virtual" \
  -D "Impresora virtual con backend personalizado" \
  -o printer-is-shared=true \
  -E
```

#### Opción 3: file:// URI (Simple pero limitado) ⚠️

**Nota:** La URI `file://` tiene limitaciones y puede no funcionar correctamente con colas raw (sin filtros). Solo funciona con colas filtradas donde CUPS redirige stdout del último filtro al archivo.

**Crear cola con file://:**
```bash
# Crear directorio para archivos generados
sudo mkdir -p /var/spool/cups-pdf/demo
sudo chmod 1777 /var/spool/cups-pdf/demo

# Crear impresora virtual (requiere cola filtrada, no raw)
sudo lpadmin -p ImpresoraVirtual \
  -v file:/var/spool/cups-pdf/demo/ \
  -m raw \
  -L "Impresora Virtual" \
  -D "Impresora virtual para pruebas" \
  -o printer-is-shared=true \
  -E
```

**Limitaciones:**
- ⚠️ Solo funciona con colas filtradas (no raw)
- ⚠️ Puede no escribir nada si no hay filtros aplicados
- ⚠️ No es confiable para producción

**Verificar instalación (cualquier opción):**
```bash
lpstat -p -d
lpstat -v ImpresoraVirtual
```

**Probar impresión:**
```bash
echo "Test de impresión virtual" | lp -d ImpresoraVirtual
```

**Ubicación de archivos generados:**
- **ippeveprinter:** `~/PDF/` (por defecto) o directorio especificado con `-d`
- **Backend personalizado:** `/var/spool/cups-pdf/demo/`
- **file:// URI:** `/var/spool/cups-pdf/demo/`

### 1.3 Configuración de Archivos Principales

#### 1.3.1 Archivo /etc/cups/cupsd.conf

Este archivo controla el comportamiento del servidor CUPS. Edite:[10][11][12]

```bash
sudo cp /etc/cups/cupsd.conf /etc/cups/cupsd.conf.backup
sudo nano /etc/cups/cupsd.conf
```

**Configuración recomendada:**

```apache
# Información administrativa
ServerName printsvr.local
ServerAdmin [email protected]

# Escuchar en todas las interfaces de la red local
Listen localhost:631
Listen 192.168.50.50:631

# Nivel de registro
LogLevel info
MaxLogSize 10485760

# Habilitar registro de páginas impresas (page_log)
PageLogFormat %p %u %j %T %P %C %{job-billing} %{job-originating-host-name} %{job-name} %{media} %{sides}

# Compartir impresoras en la red (requiere Avahi)
Browsing Yes
BrowseLocalProtocols dnssd

# Permitir acceso básico desde toda la red PRINT-LAN (para impresión)
<Location />
  Order deny,allow
  Allow from localhost
  Allow from 127.0.0.1
  Allow from 192.168.50.0/24
</Location>

# Restringir administración web SOLO a IP administrativa (192.168.50.60) y localhost
<Location /admin>
  Order deny,allow
  Deny from all
  Allow from localhost
  Allow from 127.0.0.1
  Allow from 192.168.50.60
  Require user @SYSTEM @lpadmin root
</Location>

# Restricción adicional para configuración administrativa web
<Location /admin/conf>
  AuthType Default
  Require user @SYSTEM
  Order deny,allow
  Deny from all
  Allow from localhost
  Allow from 127.0.0.1
  Allow from 192.168.50.60
</Location>

# Permitir acceso a impresoras desde toda PRINT-LAN (para impresión normal)
<Location /printers>
  Order deny,allow
  Allow from localhost
  Allow from 127.0.0.1
  Allow from 192.168.50.0/24
</Location>

# Políticas por defecto
<Policy default>
  <Limit Send-Document Send-URI Hold-Job Release-Job Restart-Job Purge-Jobs>
    Require user @owner @lpadmin
    Order deny,allow
  </Limit>
  <Limit Create-Printer-Subscription CUPS-Add-Modify-Printer CUPS-Delete-Printer CUPS-Add-Modify-Class CUPS-Delete-Class CUPS-Set-Default>
    AuthType Default
    Require user @SYSTEM @lpadmin root
    Order deny,allow
  </Limit>
</Policy>

# Permitir operaciones administrativas desde socket local (lpadmin desde línea de comandos)
<Location /admin>
  AuthType Default
  Require user @SYSTEM @lpadmin root
  Order deny,allow
  Allow from localhost
  Allow from 127.0.0.1
</Location>
```

**Nota de seguridad:** Para producción, nunca permita acceso administrativo desde interfaces públicas. Siempre restrinja `/admin` a localhost o IPs específicas.[13][14]

#### 1.3.1.1 Restricciones de Seguridad Administrativa

**IP Administrativa:** `192.168.50.60` (PC Rod - Administrador)

La configuración anterior restringe el acceso administrativo de CUPS solo a:
- **localhost** (127.0.0.1) - Para administración local
- **192.168.50.60** - IP administrativa del administrador

**Mientras que permite acceso de impresión a:**
- Toda la red PRINT-LAN (192.168.50.0/24) - Para usuarios normales que necesitan imprimir

**Verificación de seguridad:**

```bash
# Verificar sintaxis de configuración de CUPS
sudo cupsd -t

# Verificar configuración actual
sudo cupsctl

# Probar acceso administrativo desde IP no autorizada (debe fallar)
curl -u admin:password http://192.168.50.50:631/admin/
# Error esperado: 403 Forbidden o conexión rechazada

# Probar acceso administrativo desde IP autorizada (192.168.50.60)
curl -u admin:password http://192.168.50.50:631/admin/
# Debe funcionar correctamente

# Verificar logs de acceso
sudo tail -f /var/log/cups/access_log
```

**Importante:** Si necesitas cambiar la IP administrativa en el futuro, edita `/etc/cups/cupsd.conf` y reemplaza `192.168.50.60` con la nueva IP, luego reinicia CUPS:

```bash
sudo systemctl restart cups
```

#### 1.3.1.2 Ajuste Necesario para Permitir Operaciones Administrativas Locales

**⚠️ IMPORTANTE:** Para que `lpadmin` funcione correctamente desde la línea de comandos (para agregar impresoras), se requiere un ajuste adicional en la sección `<Location /admin>`.

En `/etc/cups/cupsd.conf`, cambia la línea:
```apache
Require user @lpadmin
```

Por:
```apache
Require user @SYSTEM @lpadmin root
```

Esto permite que `sudo lpadmin` (ejecutado como root) tenga acceso a las operaciones administrativas de CUPS.

Reinicia CUPS después del cambio:
```bash
sudo sed -i 's/Require user @lpadmin/Require user @SYSTEM @lpadmin root/' /etc/cups/cupsd.conf
sudo systemctl restart cups
```

#### 1.3.2 Archivo /etc/cups/cups-files.conf

Este archivo controla rutas de archivos y directorios. Configuración:[15][10]

```bash
sudo nano /etc/cups/cups-files.conf
```

```apache
# Usuario y grupo del servidor
User lp
Group lp

# Ubicaciones de archivos de log
AccessLog /var/log/cups/access_log
ErrorLog /var/log/cups/error_log
PageLog /var/log/cups/page_log  # Habilitar registro de páginas impresas (requerido para cuotas)

# Directorio raíz del servidor
ServerRoot /etc/cups

# Directorio de datos
DataDir /usr/share/cups

# Directorio de binarios
ServerBin /usr/lib/cups

# Directorio de caché
CacheDir /var/cache/cups

# Directorio de trabajos
RequestRoot /var/spool/cups

# Archivo de configuración de impresoras
Printcap /etc/printcap

# Permisos de archivos
ConfigFilePerm 0640
LogFilePerm 0644
```

**Verificar que PageLog esté habilitado:**

```bash
# Verificar si PageLog está habilitado
sudo cupsctl | grep PageLog
# Debe mostrar: PageLog /var/log/cups/page_log

# Si no está habilitado, asegúrate de que la línea PageLog esté en cups-files.conf
grep -i pagelog /etc/cups/cups-files.conf

# Verificar permisos del archivo de log
sudo touch /var/log/cups/page_log
sudo chown lp:lp /var/log/cups/page_log
sudo chmod 644 /var/log/cups/page_log
```

Reinicie CUPS para aplicar cambios:

```bash
sudo systemctl restart cups

# Verificar que el servicio inició correctamente
sudo systemctl status cups

# Verificar que PageLog está escribiendo
sudo tail -f /var/log/cups/page_log
```

### 1.4 Configuración de Impresora Epson L3250

**IP de la Impresora:** 192.168.50.10 (reservada en AP)  
**MAC Address:** 64-c6-d2-8c-57-7e

#### 1.4.1 Instalación de Drivers

**Estado Actual:** ✅ Ya instalado (`printer-driver-escpr`)

Para Epson L3250, el driver ESC/P-R ya está instalado:[16][17]

```bash
# Verificar instalación
dpkg -l | grep escpr
```

#### 1.4.2 Verificar Soporte IPP Everywhere

La Epson L3250 soporta IPP/AirPrint. Verifique conectividad:[18][19]

```bash
# Busque impresoras en la red PRINT-LAN
ippfind

# Pruebe capacidades IPP
ipptool -tv ipp://192.168.50.10/ipp/print get-printer-attributes.test | grep -E "ipp-versions-supported|document-format-supported"
```

**Result**

```bash
roderick@printsvr:~$ dpkg -l | grep escpr
ii  printer-driver-escpr            1.7.17-4                             amd64        printer driver for Epson Inkjet that use ESC/P-R
roderick@printsvr:~$ ippfind
ipp://EPSON8C577E.local:631/ipp/print
roderick@printsvr:~$ ipptool -tv ipp://192.168.50.10/ipp/print get-printer-attributes.test | grep -E "ipp-versions-supported|document-format-supported"
        document-format-supported (1setOf mimeMediaType) = application/octet-stream,image/pwg-raster,application/vnd.epson.escpr
        ipp-versions-supported (1setOf keyword) = 1.0,1.1,2.0
roderick@printsvr:~$
```
#### 1.4.3 Crear Cola de Impresión IPP Everywhere

Use `lpadmin` para crear la cola sin necesidad de PPD específico:[20][21][22][5]

**⚠️ NOTA IMPORTANTE:** En Debian 13, el driver `everywhere` puede no funcionar con todas las impresoras IPP. Se recomienda usar el driver `driverless` que es más confiable.

```bash
# Método 1: Driverless (RECOMENDADO en Debian 13)
sudo lpadmin -p EPSON_L3250 \
  -v ipp://192.168.50.10/ipp/print \
  -m driverless:ipp://192.168.50.10/ipp/print \
  -L "Oficina Principal" \
  -D "Epson L3250 Color Inkjet" \
  -o printer-is-shared=true \
  -o printer-error-policy=retry-job \
  -E

# Método 2: IPP Everywhere (fallback si driverless no funciona)
sudo lpadmin -p EPSON_L3250 \
  -v ipp://192.168.50.10/ipp/print \
  -m everywhere \
  -L "Oficina Principal" \
  -D "Epson L3250 Color Inkjet" \
  -o printer-is-shared=true \
  -o printer-error-policy=retry-job \
  -E
```

**Explicación de parámetros:**
- `-p`: Nombre de la cola[22]
- `-v`: URI del dispositivo (ipp://IP/ipp/print)[20]
- `-m driverless:ipp://...`: Usa driver driverless con capacidades de la impresora remota (RECOMENDADO)
- `-m everywhere`: Usa generación automática de PPD mediante consulta IPP[23][21] (fallback)
- `-L`: Ubicación física[20]
- `-D`: Descripción[20]
- `-o printer-is-shared=true`: Comparte la impresora en red[24]
- `-E`: Habilita la cola y acepta trabajos[21][20]

**Resultado esperado en Debian 13 con Epson L3250:**

```bash
roderick@printsvr:~$ sudo lpadmin -p EPSON_L3250 \
  -v ipp://192.168.50.10/ipp/print \
  -m driverless:ipp://192.168.50.10/ipp/print \
  -L "Oficina Principal" \
  -D "Epson L3250 Color Inkjet" \
  -o printer-is-shared=true \
  -o printer-error-policy=retry-job \
  -E
roderick@printsvr:~$  # ✅ Sin errores - impresora creada exitosamente
```

Verifique la creación:

```bash
lpstat -p Epson_L3250 -l
lpstat -s
ls -l /etc/cups/ppd/Epson_L3250.ppd
```

#### 1.4.4 Estado Verificado (30/10/2025)

**✅ Impresora Epson L3250 Configurada Exitosamente**

Después de seguir los pasos anteriores, se logró:

1. **Identificación de la impresora:**
   - Descubierta via mDNS: `ipp://EPSON8C577E.local:631/ipp/print`
   - Dirección IP: 192.168.50.10
   - Formatos soportados: application/octet-stream, image/pwg-raster, application/vnd.epson.escpr
   - Versiones IPP: 1.0, 1.1, 2.0

2. **Configuración en CUPS:**
   - **Nombre:** EPSON_L3250
   - **URI:** ipp://192.168.50.10/ipp/print
   - **Driver:** driverless (IPP Everywhere con capacidades remotas)
   - **Ubicación:** Oficina Principal
   - **Descripción:** Epson L3250 Color Inkjet
   - **Compartida:** Sí (printer-is-shared=true)
   - **Política de errores:** retry-job

3. **Ajustes necesarios en `/etc/cups/cupsd.conf`:**
   - Se modificó la línea `Require user @lpadmin` a `Require user @SYSTEM @lpadmin root` para permitir que `sudo lpadmin` funcione correctamente.

4. **Estado actual:**
   ```bash
   roderick@printsvr:~$ lpstat -p -d
   la impresora EPSON_L3250 está inactiva.  activada desde mié 31 dic 1969 18:00:00
   no hay un destino predeterminado del sistema
   roderick@printsvr:~$ lpstat -v EPSON_L3250
   dispositivo para EPSON_L3250: ipp://192.168.50.10/ipp/print
   ```

La impresora está lista para usar. Próximo paso: Configurar cuotas nativas de CUPS (sección 1.5).

### 1.5 Configuración de Cuotas Nativas de CUPS

CUPS implementa cuotas por usuario mediante tres opciones:[25][26][27][28][29]

#### 1.5.1 Parámetros de Cuotas

- **job-quota-period**: Período en segundos (86400 = 1 día, 604800 = 1 semana)[27][25]
- **job-page-limit**: Límite de páginas[29][25]
- **job-k-limit**: Límite de tamaño en kilobytes[25][29]

#### 1.5.2 Ejemplo: Cuota Semanal

```bash
# Establecer cuota de 100 páginas por semana (según requisitos del proyecto)
sudo lpadmin -p EPSON_L3250 \
  -o job-quota-period=604800 \
  -o job-page-limit=100

# Aplicar también a la impresora virtual
sudo lpadmin -p ImpresoraVirtual \
  -o job-quota-period=604800 \
  -o job-page-limit=100
```

#### 1.5.3 Ejemplo: Cuota Diaria

```bash
# Establecer cuota de 20 páginas por día
sudo lpadmin -p Epson_L3250 \
  -o job-quota-period=86400 \
  -o job-page-limit=20
```

#### 1.5.4 Verificar Cuotas Activas

**Método 1: Ver todas las opciones de la impresora**
```bash
# Ver TODAS las opciones (las cuotas aparecen aquí)
lpoptions -p EPSON_L3250

# O ver solo las opciones relacionadas con job
lpoptions -p EPSON_L3250 | grep job-
```

**Salida esperada:**
```
job-quota-period=86400 job-page-limit=20
```

**Método 2: Verificar el archivo PPD de la impresora**
```bash
# Buscar las opciones de cuota en el PPD
sudo grep -i "job-quota\|job-page\|job-k" /etc/cups/ppd/EPSON_L3250.ppd
```

**Método 3: Ver configuración completa con lpstat**
```bash
# Ver configuración completa de la impresora
lpstat -p EPSON_L3250 -l

# Ver todas las opciones activas
lpstat -p EPSON_L3250 -o
```

**Método 4: Verificar el archivo PPD directamente (más confiable)**
```bash
# Ver si las cuotas están en el archivo PPD
sudo grep -E "job-quota|job-page|job-k" /etc/cups/ppd/EPSON_L3250.ppd

# O ver todo el contenido relacionado con quotas
sudo cat /etc/cups/ppd/EPSON_L3250.ppd | grep -A 5 -B 5 quota
```

**Método 5: Verificar en el archivo de configuración de CUPS**
```bash
# Ver la configuración de la impresora en CUPS
sudo cat /etc/cups/printers.conf | grep -A 10 EPSON_L3250
```

**Si las cuotas NO aparecen en `lpoptions -l`:**
- Esto es normal, `lpoptions -l` muestra solo opciones de impresión (papel, calidad, etc.)
- Las cuotas son opciones administrativas que se guardan pero no aparecen en la lista de opciones de impresión
- Usa `lpoptions -p EPSON_L3250` (sin `-l`) para ver todas las opciones guardadas

**Importante:** No hay forma directa de consultar el estado actual de cuota de un usuario. Debe solicitar la lista de trabajos con `lpstat -o` y calcular manualmente.[25]

```bash
roderick@printsvr:~$ # Usa el nombre exacto: EPSON_L3250 (todo mayúsculas)
sudo lpadmin -p EPSON_L3250 \
  -o job-quota-period=86400 \
  -o job-page-limit=20
roderick@printsvr:~$ sudo systemctl restart cups
roderick@printsvr:~$ sudo grep -E "job-quota|job-page" /etc/cups/ppd/EPSON_L3250.ppd
roderick@printsvr:~$ sudo cat /etc/cups/printers.conf | grep -A 15 EPSON_L3250
<Printer EPSON_L3250>
PrinterId 2
UUID urn:uuid:a32559e2-dd40-3856-77c4-f7fa449b5e20
Info Epson L3250 Color Inkjet
Location Oficina Principal
MakeModel EPSON L3250 Series, driverless, cups-filters 1.28.17
DeviceURI ipp://192.168.50.10/ipp/print
State Idle
StateTime 0
ConfigTime 1761867490
Type 36876
Accepting Yes
Shared Yes
JobSheets none none
QuotaPeriod 86400
PageLimit 20
roderick@printsvr:~$ echo "Test quota" | lp -d EPSON_L3250
la id solicitada es EPSON_L3250-1 (0 archivo(s))
roderick@printsvr:~$ tail -n 5 /var/log/cups/page_log
EPSON_L3250 roderick 1 [30/Oct/2025:17:38:56 -0600] total 1 - localhost (stdin) - -
roderick@printsvr:~$
```

#### 1.5.5 Comportamiento al Exceder Cuota

Cuando un usuario excede su cuota, CUPS rechaza el trabajo con un mensaje de error. El usuario verá algo similar a:

```
lp: Error - Quota limit reached for user
```

El trabajo aparecerá en error_log:

```bash
sudo tail -f /var/log/cups/error_log
# Ejemplo de mensaje:
# [Job 123] Job exceeds user quota (100 pages/week)
```

### 1.6 Logs de CUPS

#### 1.6.1 Ubicación y Formato

CUPS genera tres logs principales:[30][31][15]

- **access_log**: `/var/log/cups/access_log` - Accesos HTTP/IPP en formato Common Log[32]
- **error_log**: `/var/log/cups/error_log` - Errores y eventos del sistema[15]
- **page_log**: `/var/log/cups/page_log` - Registro de páginas impresas[33][25]

#### 1.6.2 Formato de page_log

Según la documentación oficial de CUPS, el formato estándar es:[11][33][25]

```
printer user job-id date-time total num-sheets job-billing job-originating-host-name job-name media sides
```

**Ejemplo real:**

```
Epson_L3250 jsmith 245 [29/Oct/2025:15:30:45 +0000] total 3 - 192.168.50.100 document.pdf na_letter_8.5x11in one-sided
```

**Campos:**
1. `printer`: Nombre de la impresora
2. `user`: Usuario que envió el trabajo
3. `job-id`: ID del trabajo
4. `date-time`: Fecha/hora en formato Apache
5. `total`: Palabra fija "total"
6. `num-sheets`: Número de hojas impresas
7. `job-billing`: Código de facturación (opcional, `-` si vacío)
8. `job-originating-host-name`: Host origen
9. `job-name`: Nombre del documento
10. `media`: Tamaño del papel
11. `sides`: Una o dos caras

#### 1.6.3 Habilitar page_log

En `/etc/cups/cupsd.conf`, configure:[11]

```apache
# Formato completo de page_log
PageLogFormat %p %u %j %T %P %C %{job-billing} %{job-originating-host-name} %{job-name} %{media} %{sides}
```

Alternativamente, en versiones recientes, configure en `/etc/cups/cups-files.conf`:[31][30]

```apache
PageLog /var/log/cups/page_log
```

Reinicie CUPS:

```bash
sudo systemctl restart cups
```

### 1.7 Compatibilidad con Avahi/mDNS

**Estado Actual:** ✅ **COMPLETADO** - Verificado 30/10/2025
- ✅ avahi-daemon instalado
- ✅ Servicio activo y habilitado al inicio
- ⚠️ UFW aún no configurado (ver Fase 9)

Para que las impresoras sean detectables automáticamente en la red:[34][24][6]

```bash
# Instalar Avahi (YA INSTALADO ✅)
sudo apt install avahi-daemon -y
sudo apt install avahi-utils -y

sudo systemctl enable avahi-daemon
sudo systemctl start avahi-daemon

# Permitir puerto mDNS en firewall (PENDIENTE - hacer en Fase 9)
sudo ufw allow 5353/udp
```

En `/etc/cups/cupsd.conf`, asegúrese de tener:

```apache
Browsing Yes
BrowseLocalProtocols dnssd
```

Verifique que las impresoras se anuncian:

```bash
avahi-browse -r _ipp._tcp
avahi-browse -r _ipps._tcp
```

## 2. Samba para Compartir Impresoras con Windows ⚠️ OPCIONAL

**⚠️ IMPORTANTE:** Esta sección completa (2.1 a 2.8) **NO se necesita** si usas IPP Everywhere + Avahi (recomendado). Solo instala y configura Samba si:
- Tienes sistemas Windows muy antiguos (Windows 7/8 o anteriores) que no soportan bien IPP Everywhere
- Prefieres usar específicamente el protocolo SMB/CIFS por razones administrativas
- Necesitas compartir archivos además de impresoras

**Nota:** Samba es opcional para este proyecto. PRINT-LAN utiliza principalmente IPP Everywhere para impresión, que funciona nativamente en Windows 10/11 sin necesidad de Samba. Esta sección se proporciona solo si se requiere compatibilidad con sistemas Windows antiguos o preferencias específicas de administración.

**Si NO usas Samba:** Salta toda la sección 2 y ve directamente a la sección 3 (SNMP).

### 2.1 Instalación

**⚠️ Omitir si NO usas Samba (recomendado con IPP Everywhere)**

```bash
sudo apt install samba samba-client -y
```

### 2.2 Configuración de /etc/samba/smb.conf

**⚠️ Omitir si NO usas Samba (recomendado con IPP Everywhere)**

Edite el archivo de configuración:[35][36][37]

```bash
sudo cp /etc/samba/smb.conf /etc/samba/smb.conf.backup
sudo nano /etc/samba/smb.conf
```

**Configuración recomendada:**

```ini
[global]
   workgroup = WORKGROUP
   server string = Servidor de Impresion Debian
   netbios name = PRINTSVR
   security = user
   map to guest = never
   
   # Soporte de impresión CUPS
   printing = cups
   printcap name = cups
   load printers = yes
   
   # Restricciones de seguridad
   hosts allow = 127.0.0.1 192.168.50.0/24
   hosts deny = 0.0.0.0/0
   
   # Deshabilitar invitado
   guest ok = no
   
   # Logs
   log file = /var/log/samba/log.%m
   max log size = 1000
   log level = 2

# Compartir todas las impresoras CUPS
[printers]
   comment = Todas las Impresoras
   path = /var/spool/samba
   browseable = yes
   printable = yes
   guest ok = no
   read only = yes
   create mask = 0700
   valid users = @printusers
   
# Compartir drivers (opcional, para auto-instalación en Windows)
[print$]
   comment = Controladores de Impresora
   path = /var/lib/samba/drivers
   browseable = yes
   read only = yes
   guest ok = no
   write list = @printadmins
```

### 2.3 Crear Directorios y Permisos

**⚠️ Omitir si NO usas Samba (recomendado con IPP Everywhere)**

```bash
# Directorio de spool
sudo mkdir -p /var/spool/samba
sudo chmod 1777 /var/spool/samba

# Directorio de drivers (opcional)
sudo mkdir -p /var/lib/samba/drivers
sudo chown root:printadmins /var/lib/samba/drivers
sudo chmod 775 /var/lib/samba/drivers
```

### 2.4 Gestión de Usuarios

**⚠️ Omitir si NO usas Samba (recomendado con IPP Everywhere)**

```bash
# Crear grupo de usuarios de impresión
sudo groupadd printusers
sudo groupadd printadmins

# Añadir usuarios al grupo
sudo usermod -aG printusers usuario1
sudo usermod -aG printadmins admin1

# Crear usuarios de Samba (requiere contraseña)
sudo smbpasswd -a usuario1
sudo smbpasswd -a admin1

# Habilitar usuarios
sudo smbpasswd -e usuario1
sudo smbpasswd -e admin1
```

### 2.5 Configurar CUPS para Samba

**⚠️ Omitir si NO usas Samba (recomendado con IPP Everywhere)**

Edite `/etc/cups/mime.convs` para permitir datos RAW:[38]

```bash
sudo nano /etc/cups/mime.convs
```

Descomente la línea:

```
application/octet-stream   application/vnd.cups-raw   0   -
```

Edite `/etc/cups/mime.types`:

```bash
sudo nano /etc/cups/mime.types
```

Descomente:

```
application/octet-stream
```

### 2.6 Reiniciar Servicios

**⚠️ Omitir si NO usas Samba (recomendado con IPP Everywhere)**

```bash
sudo systemctl restart cups
# ⚠️ Solo ejecutar smbd/nmbd si usas Samba
sudo systemctl restart smbd
sudo systemctl restart nmbd
sudo systemctl enable smbd
sudo systemctl enable nmbd
```

### 2.7 Pruebas con smbclient

**⚠️ Omitir si NO usas Samba (recomendado con IPP Everywhere)**

```bash
# Listar recursos compartidos
smbclient -L localhost -U usuario1

# Ver impresoras compartidas
smbclient -L //printsvr/printers -U usuario1

# Verificar conectividad desde Windows
smbclient //192.168.50.50/printers -U usuario1
```

### 2.8 Puertos para Firewall

**⚠️ Omitir esta sección si NO usas Samba (recomendado con IPP Everywhere)**

```bash
# Permitir Samba en UFW (opcional, solo si Samba está habilitado)
# ⚠️ NO ejecutar estos comandos si usas solo IPP Everywhere + Avahi
sudo ufw Allow from 192.168.50.60 to any port 139 proto tcp
sudo ufw Allow from 192.168.50.60 to any port 445 proto tcp
sudo ufw Allow from 192.168.50.60 to any port 137 proto udp
sudo ufw Allow from 192.168.50.60 to any port 138 proto udp
```

## 3. SNMP: Monitoreo de Impresoras

### 3.1 Instalación de Net-SNMP

**Estado Actual:** ✅ **COMPLETADO** - Verificado 30/10/2025
- ✅ snmp, snmpd instalados y activos
- ✅ snmp-mibs-downloader instalado (como dependencia)
- ⚠️ Configuración pendiente: restringir acceso a PRINT-LAN

```bash
# YA INSTALADO ✅
sudo apt install snmp snmpd snmp-mibs-downloader libsnmp-dev -y
```

### 3.2 Configurar MIBs

Habilite el uso de MIBs no-libres:[39]

```bash
sudo nano /etc/snmp/snmp.conf
```

Comente la línea:

```
# mibs :
```

Esto permite cargar todos los MIBs automáticamente.

### 3.3 Monitoreo SNMPv2c a la Epson L3250

#### 3.3.1 OIDs Útiles de Printer-MIB

Según RFC 3805 y Printer-MIB:[40][41][42][43][44]

**Estado de la Impresora:**
- `1.3.6.1.2.1.25.3.2.1.5.1` - Estado operacional (up/down/warning)[41]
- `1.3.6.1.2.1.25.3.5.1.1.1` - Estado actual (idle/printing/warmup)[41]
- `1.3.6.1.2.1.25.3.5.1.2.1` - Detección de errores (lowPaper, noToner, jammed)[41]

**Contadores de Páginas:**
- `1.3.6.1.2.1.43.10.2.1.4.1` - prtMarkerLifeCount: Total de páginas impresas[20]
- `1.3.6.1.2.1.43.10.2.1.5.1` - prtMarkerPowerOnCount: Páginas desde encendido[20]

**Niveles de Suministros:**
- `1.3.6.1.2.1.43.11.1.1.9` - prtMarkerSuppliesLevel: Nivel actual[20]
- `1.3.6.1.2.1.43.11.1.1.8` - prtMarkerSuppliesMaxCapacity: Capacidad máxima[20]
- `1.3.6.1.2.1.43.11.1.1.6` - prtMarkerSuppliesDescription: Descripción del suministro[20]

**Información General:**
- `1.3.6.1.2.1.43.5.1.1.16.1` - prtGeneralPrinterName: Nombre de la impresora[20]
- `1.3.6.1.2.1.43.5.1.1.17.1` - prtGeneralSerialNumber: Número de serie[20]
- `1.3.6.1.2.1.43.16.5.1.2.1.1` - Mensaje del display[41]

#### 3.3.2 Comandos de Consulta

```bash
# Información general del sistema
snmpwalk -v2c -c public 192.168.50.10 1.3.6.1.2.1.1

# Estado de la impresora
snmpget -v2c -c public 192.168.50.10 1.3.6.1.2.1.25.3.2.1.5.1

# Contador total de páginas
snmpget -v2c -c public 192.168.50.10 1.3.6.1.2.1.43.10.2.1.4.1

# Niveles de tinta/toner (tabla completa)
snmpwalk -v2c -c public 192.168.50.10 1.3.6.1.2.1.43.11.1.1

# Descripción de suministros
snmpwalk -v2c -c public 192.168.50.10 1.3.6.1.2.1.43.11.1.1.6

# Nivel actual de suministros
snmpwalk -v2c -c public 192.168.50.10 1.3.6.1.2.1.43.11.1.1.9
```

**⚠️ PROBLEMA CONOCIDO:** En modelos EcoTank de Epson (como L3250), los OIDs estándar de Printer-MIB pueden no estar disponibles:

- `1.3.6.1.2.1.43.10.2.1.4.1` (contador de páginas) → Devuelve "No Such Instance"
- `1.3.6.1.2.1.43.11.1.1.9` (niveles de tinta) → Devuelve "-2" (unknown)

**✅ SOLUCIÓN:** Epson expone esta información a través de **OIDs propietarios** usando frames binarios `@BDC ST2`:

```bash
# Obtener frame ST2 completo (contiene contadores y más información)
snmpget -v2c -c public 192.168.50.10 1.3.6.1.4.1.1248.1.2.2.1.1.1.4.1

# Explorar árbol Epson completo
snmpwalk -v2c -c public 192.168.50.10 .1.3.6.1.4.1.1248
```

**Parser para frame ST2:** Se ha creado un script Python (`scripts/parse_epson_st2.py`) que parsea el frame binario y extrae:
- Total print page counter
- Total print pass counter  
- Total scan counter
- Información de tinta (slots y códigos)
- Serial number

**Uso del parser:**
```bash
# Parsear frame obtenido vía SNMP
python scripts/parse_epson_st2.py "40 42 44 43 20 53 54 32 ..."

# O usar valores hardcodeados de prueba
python scripts/parse_epson_st2.py
```

**Ver documentación completa:** `problemas-y-soluciones.md` - Sección "Contador de páginas y niveles de tinta no disponibles vía SNMP estándar"

### 3.4 Configuración de SNMPv3 en el Servidor Debian

Para seguridad mejorada, configure SNMPv3 con autenticación y privacidad.[47][48][49][39]

#### 3.4.1 Detener el Servicio

```bash
sudo systemctl stop snmpd
```

#### 3.4.2 Crear Usuario SNMPv3

```bash
# Crear usuario con SHA para autenticación y AES para cifrado
# Ver credenciales completas en: Credenciales.md
sudo net-snmp-create-v3-user -ro \
  -A PrintLAN2025#SNMP-Auth! \
  -X PrintLAN2025#SNMP-Priv! \
  -a SHA \
  -x AES \
  snmp-monitor
```

Este comando crea automáticamente entradas en:
- `/var/lib/snmp/snmpd.conf` (usuario)
- `/etc/snmp/snmpd.conf` (permisos)

#### 3.4.3 Configurar /etc/snmp/snmpd.conf

```bash
# Crear backup del archivo de configuración original
sudo cp /etc/snmp/snmpd.conf /etc/snmp/snmpd.conf.backup

# Editar el archivo de configuración
sudo nano /etc/snmp/snmpd.conf
```

**Configuración completa:**

```apache
###########################################################################
# Configuración SNMPv3 para Servidor de Impresión PRINT-LAN
# Ver credenciales en: Credenciales.md
###########################################################################

# Información del sistema
sysLocation    Datacenter - Rack A5
sysContact     [email protected]
sysName        printsvr.local
sysServices    72

# Modo de operación del agente
master  agentx

# Escuchar en la interfaz LAN y localhost
# IMPORTANTE: Cambiar de solo localhost a incluir IP de red
# NOTA: Si IPv6 no está disponible, usar solo IPv4:
agentaddress  udp:127.0.0.1:161,udp:192.168.50.50:161
# Si IPv6 está disponible, puedes usar:
# agentaddress  udp:127.0.0.1:161,udp:[::1]:161,udp:192.168.50.50:161

###########################################################################
# SECTION: Vistas (Views)
# Definir qué OIDs puede consultar cada usuario
###########################################################################

# Vista: Solo información básica del sistema
view   systemonly   included   .1.3.6.1.2.1.1
view   systemonly   included   .1.3.6.1.2.1.25.1

# Vista: Solo Printer-MIB (para impresoras)
view   printeronly  included   .1.3.6.1.2.1.43

###########################################################################
# SECTION: SNMPv2c (Comunidades - OPCIONAL, puede deshabilitarse)
# Por defecto, comentar estas líneas para deshabilitar SNMPv2c
###########################################################################

# SNMPv2c habilitado por defecto (comentar para deshabilitar)
# Read-only access con comunidad "public" solo a vista systemonly
rocommunity  public default -V systemonly
rocommunity6 public default -V systemonly

# Para permitir SNMPv2c desde PRINT-LAN específicamente:
#rocommunity public  localhost -V systemonly
#rocommunity public  192.168.50.0/24 -V systemonly

###########################################################################
# SECTION: SNMPv3 (Usuarios y Grupos)
# Usuario creado previamente con: net-snmp-create-v3-user
# Ver credenciales en: Credenciales.md
###########################################################################

# NOTA: El usuario snmp-monitor ya fue creado con net-snmp-create-v3-user
# y se agregó automáticamente a /var/lib/snmp/snmpd.conf
# La línea rouser puede estar duplicada, mantener solo una

# Usuario de solo lectura con acceso a vista printeronly
rouser snmp-monitor authpriv -V printeronly

# Crear grupo con acceso limitado (alternativa a rouser directo)
group  MyROGroup  usm  snmp-monitor
access MyROGroup  ""  usm  authPriv  exact  printeronly  none  none

# Otros usuarios de ejemplo (si existen, mantener o eliminar)
# rouser authPrivUser authpriv -V systemonly

###########################################################################
# SECTION: Configuración adicional
###########################################################################

# Directorio para archivos de configuración adicionales
includeDir /etc/snmp/snmpd.conf.d

# Nombres de seguridad para consultas internas
agentSecName   internal
iquerySecName  internal
```

**⚠️ IMPORTANTE - Verificaciones necesarias:**

1. **`agentaddress`**: Debe incluir `udp:192.168.50.50:161` para escuchar en la red
2. **Vistas**: Las vistas `printeronly` y `systemonly` deben estar definidas antes de usarlas
3. **Usuario SNMPv3**: El usuario `snmp-monitor` ya debe existir (creado en paso 3.4.2)
4. **SNMPv2c**: Las líneas `rocommunity` están habilitadas por defecto. Para deshabilitar SNMPv2c completamente, comenta o elimina esas líneas.

**Nota:** El archivo puede tener contenido adicional de la instalación por defecto. La configuración arriba muestra solo las líneas esenciales. Puedes mantener otras líneas comentadas o eliminarlas según tus necesidades.

#### 3.4.4 Reiniciar y Verificar

```bash
sudo systemctl start snmpd
sudo systemctl enable snmpd
sudo systemctl status snmpd
```

#### 3.4.5 Pruebas de SNMPv3

```bash
# Desde localhost
# Ver credenciales completas en: Credenciales.md
snmpwalk -v3 -l authPriv \
  -u snmp-monitor \
  -a SHA -A PrintLAN2025#SNMP-Auth! \
  -x AES -X PrintLAN2025#SNMP-Priv! \
  localhost 1.3.6.1.2.1.43

# Desde otra máquina en la red
snmpwalk -v3 -l authPriv \
  -u snmp-monitor \
  -a SHA -A PrintLAN2025#SNMP-Auth! \
  -x AES -X PrintLAN2025#SNMP-Priv! \
  192.168.50.50 1.3.6.1.2.1.43.10.2.1.4
```

### 3.5 Reglas de UFW para SNMP

```bash
# Permitir SNMP solo desde PRINT-LAN
sudo ufw allow from 192.168.50.60 to any port 161 proto udp comment 'SNMP monitoring'
```

**Nota:** Esta regla permite solo consultas SNMP desde la IP administrativa (192.168.50.60). Para permitir desde toda PRINT-LAN, use:

```bash
sudo ufw allow from 192.168.50.0/24 to any port 161 proto udp comment 'SNMP from PRINT-LAN'
```

### 3.6 Eliminar Warnings de MIBs (Opcional)

**Problema:** Al ejecutar comandos SNMP, aparecen múltiples mensajes "Cannot find module" que aunque no afectan la funcionalidad, pueden resultar molestos.

**Explicación:** Estos warnings aparecen porque Debian no incluye MIBs estándar por defecto por razones de licencia. Los MIBs son archivos que traducen números OID a nombres legibles (ej: `sysDescr.0` en lugar de `1.3.6.1.2.1.1.1.0`). **SNMP funciona perfectamente sin ellos**, solo son útiles para hacer las consultas más legibles.

**Solución:** Instalar `snmp-mibs-downloader` para descargar automáticamente los MIBs estándar:

```bash
# Instalar el paquete
sudo apt install snmp-mibs-downloader -y

# El paquete descargará automáticamente los MIBs estándar
# Puede tardar unos minutos dependiendo de la conexión
```

**Habilitar carga de MIBs:**

```bash
# Editar configuración de SNMP
sudo nano /etc/snmp/snmp.conf
```

Comentar la línea que deshabilita MIBs:

```apache
# Antes (deshabilitado):
# mibs :

# Después (habilitado):
mibs :
```

**Verificar que funciona:**

```bash
# Prueba con nombres legibles (sin warnings)
snmpget -v2c -c public localhost sysDescr.0

# Debe mostrar:
# SNMPv2-MIB::sysDescr.0 = STRING: Linux printsvr 6.12.48+deb13-amd64...
# (Sin mensajes "Cannot find module")
```

**Nota:** Esta configuración es **opcional**. El sistema funciona perfectamente sin instalar MIBs, solo usará números OID en lugar de nombres legibles. Para proyectos de producción donde se necesita legibilidad, es recomendable instalarlos.

## 4. SoftEther VPN para Bridge de Capa 2 ⚠️ NO APLICABLE PARA ESTE PROYECTO

**Nota:** Esta sección describe SoftEther VPN para escenarios donde el servidor está en un VPS en la nube y necesita un bridge L2. **Este proyecto NO usa SoftEther VPN**; la VM está en VirtualBox con bridge directo a la NIC Ethernet del host. Esta sección se mantiene solo como referencia histórica.

~~En algunos escenarios, el servidor Debian puede estar en una red virtual (cloud VPS) y requiere un bridge L2 para recibir IP del DHCP local.[50][51][52]~~

### 4.1 Instalación de SoftEther VPN Server

#### 4.1.1 Descargar e Instalar

```bash
# Descargar SoftEther (verifique la última versión en softether.org)
cd /tmp
wget https://www.softether-download.com/files/softether/v4.42-9798-rtm-2023.06.30-tree/Linux/SoftEther_VPN_Server/64bit_-_Intel_x64_or_AMD64/softether-vpnserver-v4.42-9798-rtm-2023.06.30-linux-x64-64bit.tar.gz

# Extraer
tar xzf softether-vpnserver-*.tar.gz
cd vpnserver

# Compilar (requiere gcc, make)
sudo apt install build-essential -y
make

# Instalar en /usr/local
cd ..
sudo mv vpnserver /usr/local/
cd /usr/local/vpnserver
sudo chmod 600 *
sudo chmod 700 vpnserver vpncmd
```

#### 4.1.2 Crear Servicio systemd

```bash
sudo nano /etc/systemd/system/vpnserver.service
```

```ini
[Unit]
Description=SoftEther VPN Server
After=network.target

[Service]
Type=forking
ExecStart=/usr/local/vpnserver/vpnserver start
ExecStop=/usr/local/vpnserver/vpnserver stop
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

Habilitar e iniciar:

```bash
sudo systemctl daemon-reload
sudo systemctl enable vpnserver
sudo systemctl start vpnserver
sudo systemctl status vpnserver
```

### 4.2 Configurar Local Bridge

#### 4.2.1 Acceder a vpncmd

```bash
cd /usr/local/vpnserver
sudo ./vpncmd
# Seleccionar: 1 (Management of VPN Server)
# Hostname: [Enter] (localhost)
# Hub Name: [Enter] (server admin mode)
```

#### 4.2.2 Configurar Virtual Hub y Bridge

```
VPN Server> HubCreate VHUB
VPN Server> Hub VHUB
VPN Server/VHUB> SecureNatDisable
VPN Server/VHUB> BridgeCreate VHUB /DEVICE:eth0 /TAP:no
```

**Explicación:**
- `HubCreate`: Crea un Virtual Hub llamado "VHUB"[52]
- `SecureNatDisable`: Desactiva SecureNAT para usar bridge puro[52]
- `BridgeCreate`: Crea Local Bridge entre VHUB y la interfaz física `eth0`[52]
- `/TAP:no`: No usa TAP, usa bridge directo (requiere privilegios root)[50][52]

#### 4.2.3 Verificar Configuración

```
VPN Server/VHUB> BridgeList
```

Debería mostrar el bridge activo en `eth0`.

#### 4.2.4 Configurar Cliente VPN

En la máquina cliente (puede ser Windows o Linux):

```bash
# Instalar SoftEther VPN Client
# Conectar al servidor VPN
# El cliente obtendrá IP del DHCP de la red local automáticamente
```

**Verificación en Debian (si se usara SoftEther):**

```bash
ip addr show
# La interfaz vpn_vpn debería tener IP del rango de la red física
```

### 4.3 Consideraciones de Local Bridge

- **Sin SecureNAT:** El servidor VPN no tendrá acceso desde el lado VPN. Use una TAP interface adicional si necesita acceso.[52]
- **Permisos:** Requiere ejecutar como root para acceso a nivel de paquetes.[52]
- **Rendimiento:** Mayor que SecureNAT pero requiere configuración correcta del DHCP.[51]

## 5. UFW y Hardening Básico

### 5.1 Instalación y Configuración Inicial

**Estado Actual:** ⚠️ **PARCIAL** - Verificado 30/10/2025
- ✅ UFW instalado
- ❌ UFW INACTIVE (no habilitado)
- ❌ Reglas NO configuradas

```bash
# YA INSTALADO ✅
sudo apt install ufw -y

# Configurar políticas por defecto (PENDIENTE)
sudo ufw default deny incoming
sudo ufw default allow outgoing
```

### 5.2 Reglas para Servicios del Servidor de Impresión

```bash
# SSH (ajustar puerto si no es 22)
sudo ufw allow 22/tcp comment 'SSH'

# CUPS (IPP)
sudo ufw Allow from 192.168.50.60 to any port 631 proto tcp comment 'CUPS IPP'

# Samba (si está habilitado - opcional)
# ⚠️ Omitir estas reglas si NO usas Samba (recomendado con IPP Everywhere)
sudo ufw Allow from 192.168.50.60 to any port 139 proto tcp comment 'Samba NetBIOS'
sudo ufw Allow from 192.168.50.60 to any port 445 proto tcp comment 'Samba SMB'
sudo ufw Allow from 192.168.50.60 to any port 137 proto udp comment 'Samba NetBIOS Name'
sudo ufw Allow from 192.168.50.60 to any port 138 proto udp comment 'Samba NetBIOS Datagram'

# Avahi/mDNS
sudo ufw allow 5353/udp comment 'Avahi mDNS'

# SNMP (solo desde PRINT-LAN)
sudo ufw Allow from 192.168.50.60 to any port 161 proto udp comment 'SNMP monitoring'
```

### 5.3 Reglas para Tráfico Saliente (SNMP hacia impresora)

Por defecto, `allow outgoing` ya lo permite, pero para mayor control:

```bash
# Permitir consultas SNMP salientes
sudo ufw allow out 161/udp comment 'SNMP queries to printers'
```

### 5.4 Habilitar UFW

```bash
# ADVERTENCIA: Asegúrese de tener acceso SSH permitido antes de habilitar
sudo ufw enable
sudo ufw status verbose
```

Salida esperada:

```
Status: active
Logging: on (low)
Default: deny (incoming), allow (outgoing), disabled (routed)
New profiles: skip

To                         Action      From
--                         ------      ----
22/tcp                     ALLOW IN    192.168.50.0/24
631/tcp                    ALLOW IN    192.168.50.0/24
139,445/tcp                ALLOW IN    192.168.50.0/24
5353/udp                   ALLOW IN    192.168.50.0/24
161/udp                    ALLOW IN    192.168.50.0/24
```

### 5.5 Hardening Adicional de CUPS

#### 5.5.1 Deshabilitar Administración Remota

En `/etc/cups/cupsd.conf`:

```apache
<Location /admin>
  Order deny,allow
  Deny from all
  Allow from localhost
  Allow from 127.0.0.1
  # Permitir desde PRINT-LAN (opcional, para administración remota)
  Allow from 192.168.50.60
</Location>
```

#### 5.5.2 Forzar Autenticación

```apache
<Location /printers>
  Order deny,allow
  Deny from all
  Allow from 192.168.50.60
  AuthType Basic
  Require valid-user
</Location>
```

Añadir usuarios al grupo lpadmin:

```bash
sudo usermod -aG lpadmin usuario1
```

#### 5.5.3 Deshabilitar Navegación Innecesaria

Si no necesita que las impresoras se anuncien:

```apache
Browsing No
```

### 5.6 SSH con Claves

```bash
# Generar par de claves en el cliente
ssh-keygen -t ed25519 -C "[email protected]"

# Copiar clave pública al servidor
ssh-copy-id usuario@192.168.50.50

# En el servidor, deshabilitar autenticación por contraseña
sudo nano /etc/ssh/sshd_config
```

Configurar:

```
PasswordAuthentication no
PubkeyAuthentication yes
PermitRootLogin no
```

Reiniciar SSH:

```bash
sudo systemctl restart sshd
```

## 6. Backend de Reportes con FastAPI y Nginx

### 6.1 Instalación de Dependencias

**Estado Actual:** ✅ **COMPLETADO** - Verificado 30/10/2025
- ✅ Python 3.13.5 instalado
- ✅ pip 25.1.1 instalado
- ✅ Directorio `/opt/printreports` creado
- ✅ Entorno virtual `/opt/printreports/venv` creado
- ✅ FastAPI 0.120.2 instalado en venv
- ✅ Uvicorn 0.38.0 instalado en venv
- ✅ pysnmp-lextudio 6.3.0 instalado en venv
- ❌ Código del backend NO existe aún (main.py, page_log_parser.py, snmp_helper.py)

```bash
# YA INSTALADO ✅
sudo apt install python3 python3-pip python3-venv -y

# Directorio y venv YA CREADOS ✅
sudo mkdir -p /opt/printreports
cd /opt/printreports
python3 -m venv venv
source venv/bin/activate

# Dependencias YA INSTALADAS ✅
pip install fastapi uvicorn[standard] python-snmp pysnmp-lextudio
```

### 6.2 Parser de page_log

Crear archivo `/opt/printreports/page_log_parser.py`:

```python
import re
from datetime import datetime
from typing import List, Dict, Optional
from dataclasses import dataclass

@dataclass
class PrintJob:
    """Representa un trabajo de impresión parseado desde page_log."""
    printer: str
    user: str
    job_id: int
    timestamp: datetime
    num_sheets: int
    job_billing: Optional[str]
    originating_host: str
    job_name: str
    media: str
    sides: str

class PageLogParser:
    """Parser robusto para page_log de CUPS."""
    
    # Regex para formato estándar de CUPS page_log
    # Formato: printer user job-id [DD/Mon/YYYY:HH:MM:SS +0000] total num-sheets billing host name media sides
    LOG_PATTERN = re.compile(
        r'^(\S+)\s+(\S+)\s+(\d+)\s+\[([^\]]+)\]\s+total\s+(\d+)\s+(\S+)\s+(\S+)\s+(.+?)\s+(\S+)\s+(\S+)$'
    )
    
    @staticmethod
    def parse_line(line: str) -> Optional[PrintJob]:
        """
        Parsea una línea de page_log.
        
        Args:
            line: Línea del archivo page_log
            
        Returns:
            PrintJob si el parseo fue exitoso, None si la línea no coincide
        """
        line = line.strip()
        if not line or line.startswith('#'):
            return None
            
        match = PageLogParser.LOG_PATTERN.match(line)
        if not match:
            return None
            
        try:
            printer, user, job_id_str, date_str, num_sheets_str, \
                billing, host, job_name, media, sides = match.groups()
            
            # Parsear timestamp (formato Apache: DD/Mon/YYYY:HH:MM:SS +0000)
            timestamp = datetime.strptime(date_str, '%d/%b/%Y:%H:%M:%S %z')
            
            # Billing code puede ser '-' si está vacío
            billing = None if billing == '-' else billing
            
            return PrintJob(
                printer=printer,
                user=user,
                job_id=int(job_id_str),
                timestamp=timestamp,
                num_sheets=int(num_sheets_str),
                job_billing=billing,
                originating_host=host,
                job_name=job_name,
                media=media,
                sides=sides
            )
        except (ValueError, IndexError) as e:
            # Log error pero no interrumpir procesamiento
            print(f"Error parseando línea: {line[:50]}... - {e}")
            return None
    
    @staticmethod
    def parse_file(filepath: str) -> List[PrintJob]:
        """
        Parsea todo el archivo page_log.
        
        Args:
            filepath: Ruta al archivo page_log
            
        Returns:
            Lista de PrintJobs parseados exitosamente
        """
        jobs = []
        try:
            with open(filepath, 'r', encoding='utf-8') as f:
                for line in f:
                    job = PageLogParser.parse_line(line)
                    if job:
                        jobs.append(job)
        except FileNotFoundError:
            print(f"Archivo no encontrado: {filepath}")
        except PermissionError:
            print(f"Sin permisos para leer: {filepath}")
        
        return jobs
    
    @staticmethod
    def aggregate_by_user(jobs: List[PrintJob]) -> Dict[str, int]:
        """Agrega páginas por usuario."""
        user_pages = {}
        for job in jobs:
            user_pages[job.user] = user_pages.get(job.user, 0) + job.num_sheets
        return user_pages
    
    @staticmethod
    def aggregate_by_printer(jobs: List[PrintJob]) -> Dict[str, int]:
        """Agrega páginas por impresora."""
        printer_pages = {}
        for job in jobs:
            printer_pages[job.printer] = printer_pages.get(job.printer, 0) + job.num_sheets
        return printer_pages
```

### 6.3 Módulo SNMP

Crear archivo `/opt/printreports/snmp_helper.py`:

```python
import subprocess
from typing import Dict, Optional

class SNMPHelper:
    """Helper para consultas SNMP a impresoras."""
    
    @staticmethod
    def get_page_count(host: str, community: str = 'public') -> Optional[int]:
        """
        Obtiene el contador total de páginas de una impresora.
        OID: 1.3.6.1.2.1.43.10.2.1.4.1 (prtMarkerLifeCount)
        """
        try:
            result = subprocess.run(
                ['snmpget', '-v2c', '-c', community, host, 
                 '1.3.6.1.2.1.43.10.2.1.4.1'],
                capture_output=True,
                text=True,
                timeout=5
            )
            if result.returncode == 0:
                # Formato: "OID = Counter32: 12345"
                output = result.stdout.strip()
                value = output.split(':')[-1].strip()
                return int(value)
        except (subprocess.TimeoutExpired, ValueError, IndexError):
            pass
        return None
    
    @staticmethod
    def get_printer_status(host: str, community: str = 'public') -> Dict[str, any]:
        """
        Obtiene estado general de la impresora.
        OID: 1.3.6.1.2.1.25.3.2.1.5.1 (hrPrinterStatus)
        """
        status = {
            'reachable': False,
            'status_code': None,
            'page_count': None
        }
        
        try:
            # Obtener estado
            result = subprocess.run(
                ['snmpget', '-v2c', '-c', community, host,
                 '1.3.6.1.2.1.25.3.2.1.5.1'],
                capture_output=True,
                text=True,
                timeout=5
            )
            if result.returncode == 0:
                status['reachable'] = True
                output = result.stdout.strip()
                # Parsear valor (1=other, 2=unknown, 3=idle, 4=printing, 5=warmup)
                value_part = output.split(':')[-1].strip()
                status['status_code'] = int(value_part.split('(')[1].split(')')[0])
            
            # Obtener contador de páginas
            status['page_count'] = SNMPHelper.get_page_count(host, community)
            
        except (subprocess.TimeoutExpired, ValueError, IndexError):
            pass
        
        return status
```

### 6.4 Aplicación FastAPI

Crear archivo `/opt/printreports/main.py`:

```python
from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from typing import List, Optional
from datetime import datetime, timedelta
import os

from page_log_parser import PageLogParser, PrintJob
from snmp_helper import SNMPHelper

app = FastAPI(
    title="Print Server Reports API",
    description="API de reportes para servidor de impresión CUPS",
    version="1.0.0"
)

# Configurar CORS para PRINT-LAN
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://192.168.50.0/24"],
    allow_credentials=True,
    allow_methods=["GET"],
    allow_headers=["*"],
)

# Nota de seguridad: Las restricciones administrativas están implementadas a nivel de Nginx.
# Para una capa adicional de seguridad, puedes agregar middleware de restricción por IP:
#
# from fastapi import Request, HTTPException
# from fastapi.middleware.base import BaseHTTPMiddleware
#
# class AdminIPRestrictionMiddleware(BaseHTTPMiddleware):
#     ADMIN_IPS = ["192.168.50.60", "127.0.0.1"]
#     
#     async def dispatch(self, request: Request, call_next):
#         admin_paths = ['/admin', '/api/admin']
#         client_ip = request.client.host
#         
#         if any(request.url.path.startswith(path) for path in admin_paths):
#             if client_ip not in self.ADMIN_IPS:
#                 raise HTTPException(status_code=403, detail="Acceso administrativo restringido")
#         
#         return await call_next(request)
#
# app.add_middleware(AdminIPRestrictionMiddleware)

# Constantes
PAGE_LOG_PATH = "/var/log/cups/page_log"
COST_PER_PAGE = 0.05  # USD por página

# Cache simple (en producción, usar Redis)
_cache = {
    'jobs': None,
    'last_update': None
}
CACHE_TTL = timedelta(minutes=5)

def get_jobs(force_refresh: bool = False) -> List[PrintJob]:
    """Obtiene trabajos parseados con cache."""
    now = datetime.now()
    
    if (force_refresh or 
        _cache['jobs'] is None or 
        _cache['last_update'] is None or
        now - _cache['last_update'] > CACHE_TTL):
        
        _cache['jobs'] = PageLogParser.parse_file(PAGE_LOG_PATH)
        _cache['last_update'] = now
    
    return _cache['jobs']

@app.get("/")
def root():
    """Endpoint raíz."""
    return {
        "service": "Print Server Reports API",
        "version": "1.0.0",
        "endpoints": [
            "/summary",
            "/pages-by-user",
            "/jobs",
            "/printer-status"
        ]
    }

@app.get("/summary")
def get_summary():
    """Resumen general: páginas y costo total."""
    jobs = get_jobs()
    
    total_pages = sum(job.num_sheets for job in jobs)
    total_cost = total_pages * COST_PER_PAGE
    total_jobs = len(jobs)
    
    return {
        "total_pages": total_pages,
        "total_jobs": total_jobs,
        "total_cost_usd": round(total_cost, 2),
        "cost_per_page": COST_PER_PAGE,
        "last_updated": _cache['last_update'].isoformat() if _cache['last_update'] else None
    }

@app.get("/pages-by-user")
def get_pages_by_user():
    """Páginas impresas por usuario."""
    jobs = get_jobs()
    user_pages = PageLogParser.aggregate_by_user(jobs)
    
    # Calcular costos
    result = []
    for user, pages in sorted(user_pages.items(), key=lambda x: x[1], reverse=True):
        result.append({
            "user": user,
            "pages": pages,
            "cost_usd": round(pages * COST_PER_PAGE, 2)
        })
    
    return {"users": result}

@app.get("/jobs")
def get_jobs_list(
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=500),
    user: Optional[str] = None,
    printer: Optional[str] = None
):
    """
    Lista paginada de trabajos de impresión.
    
    Parámetros:
    - skip: Número de registros a saltar (paginación)
    - limit: Número máximo de registros a retornar
    - user: Filtrar por usuario (opcional)
    - printer: Filtrar por impresora (opcional)
    """
    jobs = get_jobs()
    
    # Filtrar
    filtered = jobs
    if user:
        filtered = [j for j in filtered if j.user == user]
    if printer:
        filtered = [j for j in filtered if j.printer == printer]
    
    # Ordenar por timestamp descendente
    filtered.sort(key=lambda x: x.timestamp, reverse=True)
    
    # Paginar
    total = len(filtered)
    paginated = filtered[skip:skip + limit]
    
    # Serializar
    result = []
    for job in paginated:
        result.append({
            "job_id": job.job_id,
            "printer": job.printer,
            "user": job.user,
            "timestamp": job.timestamp.isoformat(),
            "pages": job.num_sheets,
            "host": job.originating_host,
            "document": job.job_name,
            "media": job.media,
            "sides": job.sides
        })
    
    return {
        "total": total,
        "skip": skip,
        "limit": limit,
        "jobs": result
    }

@app.get("/printer-status")
def get_printer_status(
    host: str = Query(..., description="IP de la impresora"),
    community: str = Query("public", description="Community SNMP")
):
    """
    Consulta estado y contadores de una impresora via SNMP.
    
    Parámetros:
    - host: Dirección IP de la impresora
    - community: Community string SNMP (default: public)
    """
    status = SNMPHelper.get_printer_status(host, community)
    
    if not status['reachable']:
        raise HTTPException(status_code=503, detail="Impresora no alcanzable via SNMP")
    
    # Mapeo de códigos de estado
    status_map = {
        1: "other",
        2: "unknown",
        3: "idle",
        4: "printing",
        5: "warmup"
    }
    
    return {
        "host": host,
        "reachable": status['reachable'],
        "status": status_map.get(status['status_code'], "unknown"),
        "status_code": status['status_code'],
        "total_pages": status['page_count']
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8000)
```

### 6.5 Servicio systemd para FastAPI

Crear `/etc/systemd/system/printreports.service`:

```ini
[Unit]
Description=Print Reports FastAPI Service
After=network.target cups.service

[Service]
Type=simple
User=www-data
Group=www-data
WorkingDirectory=/opt/printreports
Environment="PATH=/opt/printreports/venv/bin"
ExecStart=/opt/printreports/venv/bin/uvicorn main:app --host 127.0.0.1 --port 8000 --workers 2
Restart=on-failure
RestartSec=5s

# Límites de recursos
LimitNOFILE=4096
MemoryMax=512M

[Install]
WantedBy=multi-user.target
```

Configurar permisos:

```bash
# Dar acceso a www-data al page_log
sudo usermod -aG lp www-data
sudo chmod 644 /var/log/cups/page_log

# Cambiar ownership de la aplicación
sudo chown -R www-data:www-data /opt/printreports

# Habilitar servicio
sudo systemctl daemon-reload
sudo systemctl enable printreports
sudo systemctl start printreports
sudo systemctl status printreports
```

### 6.6 Configuración de Nginx como Reverse Proxy

**Estado Actual:** ⚠️ **PARCIAL** - Verificado 30/10/2025
- ✅ Nginx 1.26.3 instalado y activo
- ❌ Configuración `/etc/nginx/sites-available/printreports` NO existe
- ❌ Sitio NO habilitado

Instalar Nginx:

```bash
# YA INSTALADO ✅
sudo apt install nginx -y
```

Crear configuración `/etc/nginx/sites-available/printreports`:

```nginx
# Reverse proxy para FastAPI Print Reports
upstream printreports_backend {
    server 127.0.0.1:8000;
}

server {
    listen 80;
    server_name 192.168.50.50 printsvr;
    
    # Limitar acceso solo a PRINT-LAN
    allow 192.168.50.0/24;
    deny all;
    
    # Logs
    access_log /var/log/nginx/printreports_access.log;
    error_log /var/log/nginx/printreports_error.log;
    
    # Restricción de endpoints administrativos (SOLO IP 192.168.50.60)
    location /admin/ {
        allow 192.168.50.60;
        allow 127.0.0.1;
        deny all;
        
        proxy_pass http://printreports_backend/;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        
        proxy_connect_timeout 60s;
        proxy_read_timeout 120s;
        proxy_send_timeout 120s;
    }
    
    # Restricción de endpoints de configuración administrativa (SOLO IP 192.168.50.60)
    location /api/admin/ {
        allow 192.168.50.60;
        allow 127.0.0.1;
        deny all;
        
        proxy_pass http://printreports_backend/;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        
        proxy_connect_timeout 60s;
        proxy_read_timeout 120s;
        proxy_send_timeout 120s;
    }
    
    # API endpoints públicos (acceso desde toda PRINT-LAN)
    location /api/ {
        proxy_pass http://printreports_backend/;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        
        # Timeouts
        proxy_connect_timeout 60s;
        proxy_read_timeout 120s;
        proxy_send_timeout 120s;
        
        # CORS (si es necesario)
        add_header 'Access-Control-Allow-Origin' 'http://192.168.50.0/24' always;
        add_header 'Access-Control-Allow-Methods' 'GET, OPTIONS' always;
        add_header 'Access-Control-Allow-Headers' 'Content-Type' always;
        
        if ($request_method = 'OPTIONS') {
            return 204;
        }
    }
    
    # Health check (acceso público desde PRINT-LAN)
    location /health {
        access_log off;
        return 200 "healthy\n";
        add_header Content-Type text/plain;
    }
}
```

Habilitar sitio:

```bash
sudo ln -s /etc/nginx/sites-available/printreports /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

**Nota de seguridad Nginx:** La configuración anterior restringe los endpoints administrativos (`/admin/` y `/api/admin/`) solo a la IP administrativa `192.168.50.60` y localhost, mientras que permite acceso público a los endpoints de API normales (`/api/`) desde toda la red PRINT-LAN. Esto asegura que solo el administrador pueda acceder a funciones administrativas mientras que los usuarios normales pueden usar los servicios de reportes.

**Verificación de seguridad Nginx:**

```bash
# Verificar sintaxis
sudo nginx -t

# Probar acceso administrativo desde IP no autorizada (debe fallar)
curl http://192.168.50.50/admin/
# Error esperado: 403 Forbidden

# Probar acceso administrativo desde IP autorizada (192.168.50.60)
curl http://192.168.50.50/admin/
# Debe funcionar (si está autenticado)

# Verificar logs de acceso
sudo tail -f /var/log/nginx/printreports_access.log
```

Permitir Nginx en UFW:

```bash
# Permitir acceso HTTP desde toda PRINT-LAN (para usuarios normales)
sudo ufw allow from 192.168.50.0/24 to any port 80 proto tcp comment 'Nginx print reports - PRINT-LAN'

# Opcional: Permitir acceso administrativo específico (aunque ya está restringido en Nginx)
sudo ufw allow from 192.168.50.60 to any port 80 proto tcp comment 'Nginx admin access'
```

### 6.7 Pruebas de la API

```bash
# Resumen general
curl http://192.168.50.50/api/summary

# Páginas por usuario
curl http://192.168.50.50/api/pages-by-user

# Lista de trabajos (paginado)
curl "http://192.168.50.50/api/jobs?skip=0&limit=10"

# Estado de impresora via SNMP
curl "http://192.168.50.50/api/printer-status?host=192.168.50.10&community=public"
```

## 7. Pruebas y Validación

### 7.1 Casos de Prueba

#### 7.1.1 Impresión IPP desde Linux

```bash
# Imprimir archivo de prueba
echo "Test desde Linux" | lp -d EPSON_L3250

# Verificar estado del trabajo
lpstat -o

# Ver detalles de la cola
lpq -P EPSON_L3250
```

#### 7.1.2 Impresión IPP desde Windows

En Windows 10/11:

1. **Configuración > Dispositivos > Impresoras y escáneres**
2. **Agregar impresora o escáner**
3. **La impresora no está en la lista**
4. **Seleccionar impresora compartida por nombre**: `http://192.168.50.50:631/printers/EPSON_L3250`
5. Instalar driver genérico o IPP Everywhere

**Desde PowerShell:**

```powershell
Add-Printer -ConnectionName "http://192.168.50.50:631/printers/EPSON_L3250"
```

#### 7.1.3 Impresión via Samba desde Windows

**⚠️ Omitir esta sección si NO usas Samba (recomendado usar IPP Everywhere - sección 7.1.2)**

```cmd
# Buscar servidor
net view \\192.168.50.50

# Conectar a impresora
net use LPT1: \\192.168.50.50\EPSON_L3250 /USER:usuario1

# Imprimir
copy testfile.txt \\192.168.50.50\EPSON_L3250
```

#### 7.1.4 Prueba de Cuotas

```bash
# Configurar cuota de 2 páginas para prueba
sudo lpadmin -p EPSON_L3250 -o job-quota-period=86400 -o job-page-limit=2

# Imprimir 1 página (debe funcionar)
echo "Página 1" | lp -d EPSON_L3250

# Imprimir 1 página más (debe funcionar)
echo "Página 2" | lp -d EPSON_L3250

# Imprimir 1 página adicional (debe fallar)
echo "Página 3" | lp -d EPSON_L3250
# Error esperado: lp: Error - quota limit reached
```

Verificar en error_log:

```bash
sudo tail -f /var/log/cups/error_log | grep -i quota
```

#### 7.1.5 Verificación de page_log

```bash
# Ver últimas líneas
sudo tail -20 /var/log/cups/page_log

# Contar páginas por usuario manualmente
awk '{print $2, $6}' /var/log/cups/page_log | awk '{sum[$1]+=$2} END {for(u in sum) print u, sum[u]}'

# Comparar con API
curl http://192.168.50.50/api/pages-by-user
```

#### 7.1.6 Consulta SNMP a Epson L3250

```bash
# SNMPv2c: Contador de páginas
snmpget -v2c -c public 192.168.50.10 1.3.6.1.2.1.43.10.2.1.4.1

# SNMPv2c: Estado de la impresora
snmpget -v2c -c public 192.168.50.10 1.3.6.1.2.1.25.3.2.1.5.1

# SNMPv2c: Niveles de tinta
snmpwalk -v2c -c public 192.168.50.10 1.3.6.1.2.1.43.11.1.1.9
```

#### 7.1.7 SNMPv3 al Servidor con Vista Limitada

```bash
# Intentar acceder solo a Printer-MIB (debe funcionar)
snmpwalk -v3 -l authPriv \
  -u snmp-monitor -a SHA -A PrintLAN2025#SNMP-Auth! \
  -x AES -X PrintLAN2025#SNMP-Priv! \
  192.168.50.50 1.3.6.1.2.1.43

# Intentar acceder a otros OIDs (debe fallar)
snmpwalk -v3 -l authPriv \
  -u snmp-monitor -a SHA -A PrintLAN2025#SNMP-Auth! \
  -x AES -X PrintLAN2025#SNMP-Priv! \
  192.168.50.50 1.3.6.1.2.1.2
# Error esperado: Timeout o "No Such Object"
```

#### 7.1.8 Pruebas de Firewall

```bash
# Desde IP permitida (ej: 192.168.50.60)
curl http://192.168.50.50:631

# Desde IP no permitida (simular con DROP)
sudo ufw insert 1 deny from 192.168.1.100 to any port 631
# Debería timeout o connection refused
```

### 7.2 Checklist de Demo

```markdown
[ ] CUPS instalado y ejecutándose
[ ] Impresora virtual funcional (ippeveprinter o backend personalizado), genera PDFs/PS
[ ] Epson L3250 añadida con IPP Everywhere
[ ] Impresión exitosa desde Linux (lp)
[ ] Impresión exitosa desde Windows via IPP
[ ] Impresión exitosa desde Windows via Samba  ⚠️ (Solo si usas Samba, omitir si usas solo IPP Everywhere)
[ ] Cuotas configuradas y bloquean al exceder límite
[ ] page_log registra trabajos correctamente
[ ] SNMP v2c funciona hacia Epson L3250
[ ] SNMPv3 funciona al servidor con vista limitada
[ ] SNMPv3 bloquea acceso fuera de Printer-MIB
[ ] UFW permite tráfico desde LAN
[ ] UFW bloquea tráfico desde IPs no autorizadas
[ ] FastAPI devuelve reportes correctos
[ ] Nginx proxy funciona en /api/
[ ] Avahi anuncia impresoras en la red
```

## 8. Troubleshooting

### 8.1 Epson L3250

#### 8.1.1 OIDs Disponibles

La Epson L3250 soporta Printer-MIB estándar pero puede tener implementación parcial. Los OIDs más confiables son:[46][45]

- **1.3.6.1.2.1.43.10.2.1.4.1**: Contador de páginas (casi siempre disponible)
- **1.3.6.1.2.1.25.3.2.1.5.1**: Estado operacional
- **1.3.6.1.2.1.43.11.1.1.9**: Nivel de suministros (puede variar)

**Troubleshooting:**

```bash
# Probar conectividad básica
ping 192.168.50.10

# Verificar que SNMP está habilitado en la impresora
# (acceder a panel web: http://192.168.50.10)
# Ir a: Red > Configuración avanzada > SNMP > Habilitar SNMPv1/v2c

# Escanear todos los OIDs disponibles
snmpwalk -v2c -c public 192.168.50.10 .1.3.6.1 > epson_mibs.txt

# Buscar contadores en el output
grep -i "count\|page\|print" epson_mibs.txt
```

#### 8.1.2 Problemas Comunes de IPP

**Problema:** Impresora no detectada por `ippfind`

```bash
# Verificar que IPP está habilitado en la impresora
# Panel web > Red > IPP Settings > Enable IPP: Yes

# Verificar firewall local
sudo ufw status
sudo ufw allow from 192.168.50.10 to any port 631

# Verificar Avahi
sudo systemctl status avahi-daemon
avahi-browse -r _ipp._tcp
```

**Problema:** Trabajos se quedan en cola

```bash
# Ver estado detallado
lpstat -t

# Ver logs
sudo tail -f /var/log/cups/error_log

# Cancelar trabajos atascados
cancel -a Epson_L3250

# Reiniciar CUPS
sudo systemctl restart cups
```

#### 8.1.3 IP Estática o Reserva DHCP

**Opción 1: IP estática en la impresora**
- Panel LCD > Configuración > Red > TCP/IP
- Modo: Manual
- IP: 192.168.50.10
- Máscara: 255.255.255.0
- Gateway: 192.168.50.1
- DNS: 192.168.50.1 (o 1.1.1.1)

**Opción 2: Reserva DHCP en el AP (RECOMENDADO)**
- Obtener MAC de la impresora: 64-c6-d2-8c-57-7e
- Configurar reserva DHCP en el AP TL-WA901N basada en MAC
- IP reservada: 192.168.50.10

### 8.2 CUPS

#### 8.2.1 Permisos

**Error:** "cups: Permission denied"

```bash
# Verificar permisos de directorios
ls -ld /var/spool/cups /var/log/cups /etc/cups

# Corregir permisos
sudo chown root:lp /etc/cups/cupsd.conf
sudo chmod 640 /etc/cups/cupsd.conf
sudo chown -R lp:lp /var/spool/cups
sudo chown -R root:lp /var/log/cups
sudo chmod 755 /var/log/cups
```

#### 8.2.2 Client Unauthorized

**Error:** "client-error-not-authorized" al intentar administrar

```bash
# Añadir usuario al grupo lpadmin
sudo usermod -aG lpadmin $USER

# Re-login para aplicar cambios de grupo
logout
# o
su - $USER

# Verificar membresía
groups
```

#### 8.2.3 Drivers y PPD

**Problema:** Impresión genera páginas en blanco

```bash
# Verificar PPD generado
cat /etc/cups/ppd/Epson_L3250.ppd | grep -i model

# Regenerar PPD con driverless
sudo lpadmin -p EPSON_L3250 -m driverless:ipp://192.168.50.10/ipp/print

# Si falla, usar driver genérico
sudo lpadmin -p Epson_L3250 -m drv:///sample.drv/generic.ppd
```

#### 8.2.4 AirPrint/Avahi

**Problema:** Impresoras no aparecen en iOS/macOS

```bash
# Verificar que Avahi está anunciando
avahi-browse -r _ipp._tcp
avahi-browse -r _ipps._tcp

# Verificar que CUPS tiene Browsing habilitado
grep Browsing /etc/cups/cupsd.conf

# Reiniciar servicios
sudo systemctl restart avahi-daemon
sudo systemctl restart cups

# Verificar logs de Avahi
sudo journalctl -u avahi-daemon -f
```

### 8.3 SoftEther

#### 8.3.1 Local Bridge vs SecureNAT

**Local Bridge:**
- ✅ Mejor rendimiento
- ✅ Clientes reciben IP del DHCP de la red física
- ❌ El servidor VPN no es accesible desde clientes VPN
- ❌ Requiere privilegios root

**SecureNAT:**
- ✅ Servidor VPN accesible desde clientes
- ✅ DHCP integrado
- ❌ Menor rendimiento (NAT overhead)
- ✅ No requiere permisos especiales

**Cuándo usar Local Bridge:** Cuando necesitas que las máquinas VPN estén en la misma capa 2 que la LAN física, como si estuvieran conectadas al mismo switch.[52]

**Nota para este proyecto:** La VM usa bridge directo de VirtualBox, no SoftEther VPN.

#### 8.3.2 Conflictos de DHCP

**Problema:** Clientes VPN no obtienen IP

```bash
# Verificar que SecureNAT está deshabilitado
cd /usr/local/vpnserver
sudo ./vpncmd
VPN Server> Hub VHUB
VPN Server/VHUB> SecureNatStatus
# Debe decir "Disabled"

# Verificar bridge
VPN Server/VHUB> BridgeList
# Debe mostrar bridge activo en eth0

# Verificar logs
sudo journalctl -u vpnserver -f

# Verificar que DHCP de la red física está funcionando
sudo tcpdump -i eth0 port 67 or port 68
```

### 8.4 Samba

**⚠️ Omitir toda esta sección (8.4.1 a 8.4.3) si NO usas Samba (recomendado con IPP Everywhere)**

#### 8.4.1 Autenticación

**Error:** "NT_STATUS_LOGON_FAILURE"

```bash
# Verificar que el usuario existe en el sistema
id usuario1

# Verificar que tiene contraseña Samba
sudo pdbedit -L -v | grep usuario1

# Resetear contraseña Samba
sudo smbpasswd -a usuario1

# Habilitar usuario
sudo smbpasswd -e usuario1

# Verificar configuración
testparm -s
```

#### 8.4.2 Visibilidad de Colas

**Problema:** Windows no ve las impresoras compartidas

```bash
# Verificar que load printers = yes
grep "load printers" /etc/samba/smb.conf

# Verificar que las colas están compartidas en CUPS
lpstat -p | grep "is shared"

# Si no:
sudo lpadmin -p Epson_L3250 -o printer-is-shared=true

# Reiniciar servicios
sudo systemctl restart cups
sudo systemctl restart smbd nmbd

# Listar recursos desde Windows
net view \\192.168.50.50
```

#### 8.4.3 Puertos en Windows

Windows requiere estos puertos para Samba:

```
TCP 139 (NetBIOS Session)
TCP 445 (SMB)
UDP 137 (NetBIOS Name)
UDP 138 (NetBIOS Datagram)
```

Verificar firewall en Windows:

```powershell
# Como administrador
netsh advfirewall firewall add rule name="Samba SMB" dir=in action=allow protocol=TCP localport=445
netsh advfirewall firewall add rule name="Samba NetBIOS" dir=in action=allow protocol=TCP localport=139
```

## Fuentes y Referencias

Este documento se basa en documentación oficial y fuentes confiables:

**CUPS:**
-  Debian Installation Information[53]
-  SystemPrinting - Debian Wiki[1]
-  How To Install CUPS Print Server on Debian 12 - idroot[2]
-  CUPS Printer Accounting Basics (cups.org)[25]
-  cupsd.conf man page (Debian)[11]
-  Ubuntu CUPS Server Configuration[12]
-  CUPSIPPEverywhere - Debian Wiki[23]
-  CUPSDriverlessPrinting - Debian Wiki[5]
-  cupsd-logs(5) - OpenPrinting[33]

**Samba:**
-  How to share a printer on Linux with CUPS and Samba - ZDNet[35]
-  Debian and Windows Shared Printing mini-HOWTO[38]
-  Fedora File and Print Servers Guide[36]

**SNMP:**
-  Install SNMPv3 Agent on Debian Linux[39]
-  How to Configure SNMP version 3 on Debian 9[47]
-  SNMPv3 Configuration - LogicMonitor[48]
-  How to configure SNMP on Linux[49]
-  Printer-MIB: View SNMP OID List[40]
-  Printer status OIDs - ManageEngine[41]

**SoftEther:**
-  Debian TAP local bridge - SoftEther Forum[50]
-  Add Remote Linux Cloud VPS to Local LAN[51]
-  SoftEther 3.6 Local Bridges Manual[52]
-  Install on Linux and Initial Configurations[54]

**Firewall y Seguridad:**
-  How To Set Up a Firewall with UFW on Debian 12[55]
-  How to Configure UFW Firewall Rules in Debian 12[56]
-  CVE-2024-47176 CUPS Vulnerability Explained[13]
-  OpenPrinting CUPS RCE Analysis[14]

**FastAPI y Nginx:**
-  Deploy FastAPI with Gunicorn and Nginx[57]
-  Deploying FastAPI on Digital Ocean with Nginx[58]
-  Deploying FastAPI with Nginx and Systemd[59]
-  Running FastAPI applications in production[60]

**Hardware:**
-  Epson Network Guide (IPP Settings)[18]
-  Epson Administrator's Guide (SNMP)[19]

***

**Autor:** Documentación técnica basada en fuentes oficiales  
**Versión:** 2.0 (Actualizada para Debian 13 y PRINT-LAN)  
**Fecha:** Octubre 2025  
**Sistema:** Debian 13 (Trixie)  
**VM:** debian-printsvr (192.168.50.50)

---

## 📌 Notas de Actualización

Este documento ha sido actualizado para reflejar la configuración actual del proyecto:

- ✅ Debian 13 (Trixie) en lugar de Debian 12 (Bookworm)
- ✅ Red PRINT-LAN (192.168.50.0/24) en lugar de ASEISI (172.16.61.0/24)
- ✅ Todas las IPs actualizadas: VM (192.168.50.50), Epson L3250 (192.168.50.10), AP (192.168.50.1)
- ✅ Impresora virtual con `ippeveprinter` (cups-ipp-utils) en lugar de cups-pdf (no disponible en Debian 13)
- ✅ Referencias a modo NAT/Bridge y configuración actual de la VM
- ✅ Sección de SoftEther VPN marcada como no aplicable (este proyecto usa bridge directo de VirtualBox)
- ✅ Sección de Samba marcada como opcional (IPP Everywhere es el método principal)
- ✅ Reglas de firewall UFW actualizadas para PRINT-LAN
- ✅ Configuraciones de SNMP, CUPS, Nginx y FastAPI actualizadas para PRINT-LAN

**Para información específica del proyecto actual, consulta:**
- `ARQUITECTURA-VM.md` - Arquitectura y checklist completo
- `informe-contextual-topologia.md` - Topología de red detallada
- `vm-current-state.md` - Estado actual de la VM
- `guides/configuracion-nat-bridge.md` - Guía de configuración de red

---

