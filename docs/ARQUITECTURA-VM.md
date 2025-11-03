# 🏗️ Arquitectura Completa de la VM debian-printsvr

**Fecha:** 30/10/2025  
**VM:** debian-printsvr (192.168.50.50)  
**Propósito:** Servidor de impresión con CUPS, cuotas, monitoreo SNMP y dashboard web

---

## 📋 Índice

1. [Visión General](#visión-general)
2. [Stack Tecnológico](#stack-tecnológico)
3. [Arquitectura de Capas](#arquitectura-de-capas)
4. [Componentes del Sistema](#componentes-del-sistema)
5. [Checklist de Instalación](#checklist-de-instalación)
6. [Flujo de Datos](#flujo-de-datos)
7. [Configuraciones Clave](#configuraciones-clave)

---

## 🎯 Visión General

### Objetivo
Crear un servidor de impresión completo que:
- Gestione impresiones desde múltiples clientes
- Implemente cuotas por usuario (100 páginas/semana)
- Monitoree impresoras físicas vía SNMP
- Proporcione reportes web en tiempo real
- Opere de forma aislada en PRINT-LAN

### Arquitectura High-Level

```
┌─────────────────────────────────────────────────────────────┐
│                    PRINT-LAN (192.168.50.0/24)              │
│                                                              │
│  Clientes (PC Heber, etc.)                                  │
│         │                                                    │
│         ↓                                                    │
│  ┌──────────────────────────────────────────────────┐      │
│  │            VM printsvr (192.168.50.50)           │      │
│  │                                                   │      │
│  │  ┌────────────────────────────────────────────┐ │      │
│  │  │  Capa de Presentación (Puerto 80)         │ │      │
│  │  │  • Nginx (Proxy Reverso)                  │ │      │
│  │  │  • Archivos estáticos (HTML/CSS/JS)       │ │      │
│  │  └────────────────────────────────────────────┘ │      │
│  │                     ↓                             │      │
│  │  ┌────────────────────────────────────────────┐ │      │
│  │  │  Capa de Aplicación (Puerto 8000)         │ │      │
│  │  │  • FastAPI (Backend REST)                 │ │      │
│  │  │  • Uvicorn (ASGI Server)                  │ │      │
│  │  │  • Lógica de negocio                      │ │      │
│  │  └────────────────────────────────────────────┘ │      │
│  │                     ↓                             │      │
│  │  ┌────────────────────────────────────────────┐ │      │
│  │  │  Capa de Servicios (Puertos 631, 161)    │ │      │
│  │  │  • CUPS (Sistema de impresión)            │ │      │
│  │  │  • SNMP (Monitoreo)                       │ │      │
│  │  │  • Avahi (mDNS discovery)                 │ │      │
│  │  └────────────────────────────────────────────┘ │      │
│  │                     ↓                             │      │
│  │  ┌────────────────────────────────────────────┐ │      │
│  │  │  Capa de Datos                            │ │      │
│  │  │  • /var/log/cups/page_log                 │ │      │
│  │  │  • /etc/cups/ (configuración)             │ │      │
│  │  │  • /var/spool/cups/ (trabajos)            │ │      │
│  │  └────────────────────────────────────────────┘ │      │
│  │                     ↓                             │      │
│  │  ┌────────────────────────────────────────────┐ │      │
│  │  │  Capa de Seguridad                        │ │      │
│  │  │  • UFW (Firewall)                         │ │      │
│  │  │  • SSH (Puerto 22)                        │ │      │
│  │  └────────────────────────────────────────────┘ │      │
│  └───────────────────────────────────────────────────┘      │
│                     ↓                                        │
│         Impresora Epson L3250 (192.168.50.10)              │
└─────────────────────────────────────────────────────────────┘
```

---

## 🔧 Stack Tecnológico

### Sistema Operativo
- **OS:** Debian GNU/Linux 13 (Trixie)
- **Kernel:** 6.12.48+deb13-amd64
- **Arquitectura:** x86_64

### Backend y API
- **Lenguaje:** Python 3.13.5
- **Framework Web:** FastAPI 0.120.2
- **Servidor ASGI:** Uvicorn 0.38.0
- **Librerías SNMP:** pysnmp-lextudio 6.3.0
- **Validación:** Pydantic 2.12.3

### Servidor de Impresión
- **Sistema:** CUPS 2.4.10
- **Drivers:** printer-driver-escpr (Epson)
- **Discovery:** Avahi-daemon (mDNS/DNS-SD)
- **Filtros:** cups-filters

### Proxy y Web Server
- **Servidor:** Nginx 1.26.3
- **Función:** Proxy reverso, archivos estáticos

### Monitoreo
- **Protocolo:** SNMP v1/v2c
- **Daemon:** net-snmp 5.9.4
- **MIBs:** Printer-MIB, HOST-RESOURCES-MIB

### Seguridad
- **Firewall:** UFW (Uncomplicated Firewall)
- **SSH:** OpenSSH 10.0
- **SSL/TLS:** (Opcional) Certbot para HTTPS

### Herramientas de Sistema
- **Control de versiones:** Git 2.47.3
- **Gestión de paquetes:** apt, pip
- **Networking:** net-tools, iproute2

---

## 🏛️ Arquitectura de Capas

### 1. Capa de Presentación
**Responsabilidad:** Interfaz de usuario y entrega de contenido

```
┌─────────────────────────────────────┐
│         Nginx (Puerto 80)           │
│                                     │
│  • Proxy reverso a FastAPI         │
│  • Servir archivos estáticos       │
│  • Balanceo de carga (futuro)      │
│  • Logs de acceso                  │
└─────────────────────────────────────┘
```

**Archivos:**
- `/etc/nginx/sites-available/printreports`
- `/etc/nginx/nginx.conf`
- `/var/www/printreports/` (estáticos, si hay)

### 2. Capa de Aplicación
**Responsabilidad:** Lógica de negocio y API REST

```
┌─────────────────────────────────────┐
│      FastAPI + Uvicorn (8000)      │
│                                     │
│  Endpoints:                         │
│  • GET  /stats                      │
│  • GET  /users/{user}/quota         │
│  • GET  /printers/status            │
│  • GET  /jobs                       │
│  • POST /reports/generate           │
└─────────────────────────────────────┘
```

**Archivos:**
- `/opt/printreports/main.py` (aplicación FastAPI)
- `/opt/printreports/page_log_parser.py`
- `/opt/printreports/snmp_helper.py`
- `/opt/printreports/venv/` (entorno virtual)

### 3. Capa de Servicios
**Responsabilidad:** Servicios core del sistema

```
┌──────────────────────┬──────────────────────┐
│   CUPS (Puerto 631)  │  SNMP (Puerto 161)   │
│                      │                      │
│  • Gestión de colas  │  • Consultas MIB     │
│  • Cuotas nativas    │  • Estado impresoras │
│  • IPP/HTTP          │  • Contadores        │
│  • Logs (page_log)   │  • Community: public │
└──────────────────────┴──────────────────────┘
```

**Archivos CUPS:**
- `/etc/cups/cupsd.conf`
- `/etc/cups/printers.conf`
- `/var/log/cups/page_log`
- `/var/spool/cups/`

**Archivos SNMP:**
- `/etc/snmp/snmpd.conf`
- `/usr/share/snmp/mibs/`

### 4. Capa de Datos
**Responsabilidad:** Persistencia y almacenamiento

```
┌─────────────────────────────────────┐
│        Sistema de Archivos          │
│                                     │
│  • Logs de impresión (page_log)    │
│  • Configuración CUPS               │
│  • Cola de trabajos                 │
│  • Configuración del backend        │
└─────────────────────────────────────┘
```

**Estructura de datos:**
```
/var/log/cups/
├── access_log          # Accesos HTTP a CUPS
├── error_log           # Errores de CUPS
└── page_log            # ⭐ Registro de impresiones

/etc/cups/
├── cupsd.conf          # Configuración principal
├── printers.conf       # Impresoras configuradas
├── cups-files.conf     # Rutas y permisos
└── snmp.conf           # Configuración SNMP de CUPS

/var/spool/cups/
├── tmp/                # Trabajos temporales
└── cache/              # Cache de datos
```

### 5. Capa de Seguridad
**Responsabilidad:** Control de acceso y firewalling

```
┌─────────────────────────────────────┐
│       UFW + SSH (Puerto 22)         │
│                                     │
│  Reglas:                            │
│  • SSH: 192.168.50.0/24             │
│  • CUPS: 192.168.50.0/24:631        │
│  • HTTP: 192.168.50.0/24:80         │
│  • SNMP: 192.168.50.0/24:161        │
│  • Denegar resto                    │
└─────────────────────────────────────┘
```

---

## 🧩 Componentes del Sistema

### A. Sistema de Impresión (CUPS)

**Función:** Gestionar trabajos de impresión con cuotas

**Componentes:**
1. **Servidor CUPS**
   - Escucha en puerto 631 (IPP/HTTP)
   - Interfaz web de administración
   - API IPP para clientes

2. **Impresoras Configuradas**
   ```
   • ImpresoraVirtual (ippeveprinter o backend personalizado)
     - Para pruebas sin hardware
     - Genera archivos PDF/PS
     - Método: ippeveprinter (recomendado) o backend tofile
     - Cuota: 100 páginas/semana
   
   • EPSON_L3250 (ipp://192.168.50.10/ipp/print)
     - Impresora física en red
     - Driver: escpr o IPP Everywhere
     - Cuota: 100 páginas/semana
   ```

3. **Sistema de Cuotas**
   - Motor: Cuotas nativas de CUPS
   - Parámetros:
     - `job-quota-period=604800` (1 semana)
     - `job-page-limit=100` (páginas)
   - Reset: Automático cada semana

4. **Registro de Trabajos**
   - Archivo: `/var/log/cups/page_log`
   - Formato: `printer user jobid timestamp pages copies`

### B. Monitoreo SNMP

**Función:** Consultar estado de impresoras físicas

**Componentes:**
1. **Cliente SNMP** (pysnmp-lextudio)
   - Consultas a 192.168.50.10
   - Community: "public"
   - Versiones: v1, v2c

2. **MIBs Consultadas**
   ```
   • 1.3.6.1.2.1.43 (Printer-MIB)
     - .5.1.1.16.1: Estado de impresora
     - .10.2.1.4.1.1: Contador de páginas totales
     - .11.1.1.6.1.1: Nivel de tinta/toner
     - .11.1.1.9.1.1: Capacidad máxima
   
   • 1.3.6.1.2.1.25 (HOST-RESOURCES-MIB)
     - .3.2.1.3: Descripción del dispositivo
     - .3.2.1.5: Estado del dispositivo
   ```

3. **Daemon SNMPd** (Agente local)
   - Expone información de la VM
   - Puerto 161/UDP
   - Solo lectura desde PRINT-LAN

### C. Backend FastAPI

**Función:** API REST para reportes y dashboard

**Endpoints Principales:**

#### 1. `/stats` (GET)
Estadísticas generales del sistema
```json
{
  "total_jobs": 1234,
  "total_pages": 5678,
  "users_count": 2,
  "printers_count": 2,
  "period": "last_7_days"
}
```

#### 2. `/users/{username}/quota` (GET)
Cuota de un usuario específico
```json
{
  "username": "rodrigo",
  "pages_printed": 45,
  "quota_limit": 100,
  "quota_remaining": 55,
  "period_start": "2025-10-27T00:00:00",
  "period_end": "2025-11-03T00:00:00"
}
```

#### 3. `/printers/status` (GET)
Estado de todas las impresoras
```json
{
  "printers": [
    {
      "name": "EPSON_L3250",
      "ip": "192.168.50.10",
      "status": "idle",
      "total_pages": 1250,
      "ink_level": 85
    }
  ]
}
```

#### 4. `/jobs` (GET)
Lista de trabajos recientes
```json
{
  "jobs": [
    {
      "job_id": 123,
      "printer": "EPSON_L3250",
      "user": "rodrigo",
      "pages": 3,
      "timestamp": "2025-10-30T14:30:00"
    }
  ]
}
```

**Módulos del Backend:**
```
/opt/printreports/
├── main.py                    # ⭐ Aplicación FastAPI principal
├── page_log_parser.py         # Parser de page_log
├── snmp_helper.py             # Consultas SNMP
├── models.py                  # Modelos Pydantic
├── config.py                  # Configuración
├── requirements.txt           # Dependencias
└── venv/                      # Entorno virtual
```

### D. Proxy Nginx

**Función:** Proxy reverso y servidor de estáticos

**Configuración:**
```nginx
server {
    listen 80;
    server_name 192.168.50.50 printsvr;

    # Proxy a FastAPI
    location /api/ {
        proxy_pass http://127.0.0.1:8000/;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    # Archivos estáticos (dashboard)
    location / {
        root /var/www/printreports;
        index index.html;
        try_files $uri $uri/ =404;
    }

    # CUPS web interface (opcional)
    location /cups/ {
        proxy_pass http://127.0.0.1:631/;
    }
}
```

### E. Firewall (UFW)

**Reglas Configuradas:**
```bash
# SSH desde PRINT-LAN
22/tcp     ALLOW       192.168.50.0/24

# CUPS desde PRINT-LAN
631/tcp    ALLOW       192.168.50.0/24

# HTTP desde PRINT-LAN
80/tcp     ALLOW       192.168.50.0/24

# SNMP desde PRINT-LAN
161/udp    ALLOW       192.168.50.0/24

# Denegar todo lo demás
DENY       INCOMING    (default)
ALLOW      OUTGOING    (default)
```

---

## ✅ Checklist de Instalación

### Fase 1: Sistema Base ✅ COMPLETADO
- [x] Debian 13 instalado y actualizado
- [x] Sudo configurado (sin contraseña para roderick)
- [x] SSH configurado con llave
- [x] Git instalado y configurado
- [x] Sistema actualizado

### Fase 2: Paquetes del Sistema ✅ COMPLETADO
- [x] CUPS y componentes (cups, cups-client, cups-bsd, cups-filters)
- [x] Drivers de impresora (printer-driver-escpr)
- [x] Avahi daemon (descubrimiento mDNS)
- [x] SNMP (snmp, snmpd)
- [x] Nginx
- [x] Python 3.13 y pip
- [x] Build tools (build-essential, python3-dev)
- [x] Utilidades de red (net-tools, curl)
- [x] UFW (firewall)

### Fase 3: Entorno Python ✅ COMPLETADO
- [x] Entorno virtual creado (/opt/printreports/venv)
- [x] FastAPI instalado
- [x] Uvicorn instalado
- [x] pysnmp-lextudio instalado
- [x] Dependencias instaladas

### Fase 4: Configuración de CUPS ⏳ PARCIAL (Verificado: 30/10/2025)
- [x] Instalar `cups-ipp-utils` (paquete instalado, ippeveprinter disponible)
- [x] Impresora física `EPSON_L3250_Series` configurada (pero URI incorrecta: implicitclass)
- [ ] Editar `/etc/cups/cupsd.conf`
  - [ ] Configurar escucha en 192.168.50.50:631 (actualmente solo localhost:631)
  - [ ] Permitir acceso desde 192.168.50.0/24
  - [x] Habilitar browsing (Avahi) - Ya configurado "Browsing Yes"
- [ ] Corregir impresora física `EPSON_L3250_Series`
  - [ ] Cambiar Device URI a: `ipp://192.168.50.10/ipp/print`
  - [ ] Configurar driver: IPP Everywhere (everywhere)
  - [ ] Configurar cuotas: 100 páginas/semana
- [ ] Crear impresora virtual `ImpresoraVirtual`
  - [x] Paquete `cups-ipp-utils` instalado ✅
  - [ ] Ejecutar ippeveprinter como servicio systemd
  - [ ] Agregar a CUPS con lpadmin
  - [ ] Configurar cuotas: 100 páginas/semana
- [ ] Verificar permisos de logs
  - [ ] Agregar usuario al grupo `lp` (actualmente NO está)
  - [ ] Habilitar page_log en cupsd.conf o cups-files.conf
  - [ ] Verificar creación de `/var/log/cups/page_log`
- [ ] Reiniciar servicio CUPS

### Fase 5: Configuración de SNMP ⏳ PARCIAL (Verificado: 30/10/2025)
- [x] snmpd instalado y activo ✅
- [x] Archivo `/etc/snmp/snmpd.conf` existe ✅
- [ ] Editar `/etc/snmp/snmpd.conf`
  - [x] Community "public" configurado (pero con "default" no restringido)
  - [ ] Restringir acceso a 192.168.50.0/24 (actualmente permite "default")
  - [ ] Configurar syslocation y syscontact
- [ ] Probar consultas SNMP
  - [ ] `snmpwalk -v2c -c public 192.168.50.10 1.3.6.1.2.1.43`
  - [ ] Verificar respuesta de Epson L3250
- [ ] Reiniciar servicio snmpd (después de cambios)

### Fase 6: Desarrollo del Backend ⏳ PENDIENTE
- [ ] Crear estructura de proyecto en `/opt/printreports/`
  - [ ] `main.py` (aplicación FastAPI)
  - [ ] `page_log_parser.py` (parser de logs)
  - [ ] `snmp_helper.py` (consultas SNMP)
  - [ ] `models.py` (modelos Pydantic)
  - [ ] `config.py` (configuración)
  - [ ] `requirements.txt`
- [ ] Implementar endpoints de API
  - [ ] `/stats` - Estadísticas generales
  - [ ] `/users/{user}/quota` - Cuota por usuario
  - [ ] `/printers/status` - Estado de impresoras
  - [ ] `/jobs` - Lista de trabajos
- [ ] Probar API localmente
  - [ ] `uvicorn main:app --host 127.0.0.1 --port 8000`
  - [ ] Verificar endpoints con `curl`

### Fase 7: Servicio systemd ⏳ PENDIENTE
- [ ] Crear `/etc/systemd/system/printreports.service`
  - [ ] Configurar User/Group
  - [ ] Configurar WorkingDirectory
  - [ ] Configurar ExecStart con uvicorn
  - [ ] Configurar restart policies
- [ ] Habilitar servicio
  - [ ] `systemctl daemon-reload`
  - [ ] `systemctl enable printreports`
  - [ ] `systemctl start printreports`
- [ ] Verificar logs
  - [ ] `journalctl -u printreports -f`

### Fase 8: Configuración de Nginx ⏳ PENDIENTE
- [ ] Crear `/etc/nginx/sites-available/printreports`
  - [ ] Configurar proxy a FastAPI (127.0.0.1:8000)
  - [ ] Configurar server_name
  - [ ] Configurar headers
- [ ] Habilitar sitio
  - [ ] Symlink a `sites-enabled/`
  - [ ] `nginx -t` (verificar sintaxis)
  - [ ] `systemctl reload nginx`
- [ ] Probar acceso
  - [ ] `curl http://192.168.50.50/api/stats`

### Fase 9: Configuración de UFW ⏳ PENDIENTE (Verificado: 30/10/2025)
- [x] UFW instalado ✅
- [ ] Configurar reglas de firewall (UFW actualmente INACTIVE)
  - [ ] `ufw allow from 192.168.50.0/24 to any port 22 proto tcp`
  - [ ] `ufw allow from 192.168.50.0/24 to any port 631 proto tcp`
  - [ ] `ufw allow from 192.168.50.0/24 to any port 80 proto tcp`
  - [ ] `ufw allow from 192.168.50.0/24 to any port 161 proto udp`
  - [ ] `ufw allow 5353/udp` (Avahi/mDNS)
- [ ] Habilitar firewall
  - [ ] `ufw enable`
  - [ ] `ufw status verbose`
- [ ] Verificar conectividad
  - [ ] Desde PC Rod: `curl http://192.168.50.50`
  - [ ] Desde PC Heber: acceso web

### Fase 10: Pruebas de Integración ⏳ PENDIENTE
- [ ] Prueba de impresión desde cliente
  - [ ] Imprimir a ImpresoraVirtual
  - [ ] Verificar archivo generado
  - [ ] Verificar entrada en page_log
- [ ] Prueba de cuotas
  - [ ] Imprimir 100+ páginas
  - [ ] Verificar rechazo de trabajos
  - [ ] Verificar endpoint `/users/{user}/quota`
- [ ] Prueba de SNMP
  - [ ] Consultar estado de Epson
  - [ ] Verificar contador de páginas
  - [ ] Verificar endpoint `/printers/status`
- [ ] Prueba de dashboard
  - [ ] Acceder desde navegador
  - [ ] Verificar datos en tiempo real
  - [ ] Verificar gráficas (si hay)

### Fase 11: Documentación y Respaldos ⏳ PENDIENTE
- [ ] Crear snapshot "Sistema Configurado"
- [ ] Documentar configuraciones personalizadas
- [ ] Crear guía de troubleshooting
- [ ] Backup de archivos críticos
  - [ ] `/etc/cups/`
  - [ ] `/opt/printreports/`
  - [ ] `/etc/nginx/sites-available/`
  - [ ] `/etc/systemd/system/printreports.service`

---

## 🔄 Flujo de Datos

### 1. Flujo de Impresión

```
Cliente (PC Heber) [192.168.50.100]
         │
         │ IPP (Puerto 631)
         ↓
    CUPS Server [192.168.50.50]
         │
         ├─→ Verifica cuota del usuario
         │   (page_log + configuración)
         │
         ├─→ Acepta/Rechaza trabajo
         │
         └─→ Envía a impresora
             │
             ↓
    Epson L3250 [192.168.50.10]
         │
         └─→ Imprime documento
```

### 2. Flujo de Monitoreo SNMP

```
FastAPI Backend [192.168.50.50:8000]
         │
         │ SNMP v2c (Puerto 161)
         │ Community: "public"
         ↓
    Epson L3250 [192.168.50.10]
         │
         └─→ Responde con:
             • Estado (idle/printing/error)
             • Contador de páginas
             • Niveles de tinta
             • Información del dispositivo
```

### 3. Flujo de Dashboard

```
Cliente Web (Navegador)
         │
         │ HTTP (Puerto 80)
         ↓
    Nginx [192.168.50.50:80]
         │
         ├─→ /       → Archivos estáticos (HTML/CSS/JS)
         │
         └─→ /api/*  → FastAPI [127.0.0.1:8000]
                       │
                       ├─→ Lee /var/log/cups/page_log
                       │   (estadísticas de impresión)
                       │
                       ├─→ Consulta SNMP a Epson
                       │   (estado en tiempo real)
                       │
                       └─→ Retorna JSON
                           │
                           ↓
                      Cliente renderiza datos
```

---

## 🔧 Configuraciones Clave

### CUPS - `/etc/cups/cupsd.conf`

```apache
# Servidor
ServerName 192.168.50.50
ServerAdmin roderick@printsvr

# Escuchar en red local
Listen localhost:631
Listen 192.168.50.50:631

# Browsing para descubrimiento
Browsing Yes
BrowseLocalProtocols dnssd

# Acceso desde PRINT-LAN
<Location />
  Order deny,allow
  Deny from all
  Allow from localhost
  Allow from 192.168.50.0/24
</Location>

<Location /admin>
  Order deny,allow
  Deny from all
  Allow from localhost
  Allow from 192.168.50.0/24
  Require user @lpadmin
</Location>

# Logs
LogLevel info
MaxLogSize 10485760
```

### Nginx - `/etc/nginx/sites-available/printreports`

```nginx
server {
    listen 80;
    server_name 192.168.50.50 printsvr;

    # Logs
    access_log /var/log/nginx/printreports_access.log;
    error_log /var/log/nginx/printreports_error.log;

    # Proxy a FastAPI
    location /api/ {
        proxy_pass http://127.0.0.1:8000/;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Dashboard estático
    location / {
        root /var/www/printreports;
        index index.html;
        try_files $uri $uri/ =404;
    }
}
```

### Systemd - `/etc/systemd/system/printreports.service`

```ini
[Unit]
Description=Print Reports FastAPI Service
After=network.target cups.service
Wants=cups.service

[Service]
Type=simple
User=roderick
Group=roderick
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

### UFW Rules

```bash
# Estado por defecto
ufw default deny incoming
ufw default allow outgoing

# Permitir desde PRINT-LAN
ufw allow from 192.168.50.0/24 to any port 22 proto tcp comment 'SSH'
ufw allow from 192.168.50.0/24 to any port 631 proto tcp comment 'CUPS'
ufw allow from 192.168.50.0/24 to any port 80 proto tcp comment 'HTTP'
ufw allow from 192.168.50.0/24 to any port 161 proto udp comment 'SNMP'

# Habilitar
ufw enable
```

---

## 📊 Métricas de Éxito

### Disponibilidad
- Uptime objetivo: 99%
- Tiempo de respuesta API: < 500ms
- Tiempo de procesamiento de trabajos: < 5s

### Capacidad
- Trabajos simultáneos: 10+
- Usuarios concurrentes: 20+
- Consultas SNMP/minuto: 60+

### Seguridad
- Solo PRINT-LAN tiene acceso
- Autenticación SSH por llave
- Firewall activo y configurado
- Logs habilitados

---

## 🚀 Próximos Pasos

1. **Cambio a Bridge** (Prerequisito)
   - Apagar VM
   - Cambiar a modo Bridge
   - Verificar IP 192.168.50.50

2. **Configuración CUPS** (Fase 4)
   - Seguir checklist de Fase 4
   - Probar impresión

3. **Desarrollo Backend** (Fase 6)
   - Clonar/crear repositorio
   - Implementar endpoints
   - Probar localmente

4. **Integración** (Fases 7-9)
   - Systemd service
   - Nginx proxy
   - UFW firewall

5. **Pruebas** (Fase 10)
   - Validar funcionalidad completa
   - Demo en vivo

---

**Estado:** ✅ Sistema base instalado | ⏳ Configuración parcial  
**Última actualización:** 30/10/2025 22:30 (UTC-6)  
**Verificación:** Completada - Ver detalles en checklist por fase

