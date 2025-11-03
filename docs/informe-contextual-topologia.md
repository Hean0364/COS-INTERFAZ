# 🧭 Informe contextual y topología propuesta

**Proyecto:** Servidor de impresión “printsvr” (CUPS + SNMP + UFW + Nginx/FastAPI)
**Ubicación:** ASEISI – UES
**Objetivo:** Operar una red **cerrada** de impresión (**PRINT‑LAN**) aislada de la red ASEISI, sin VPN, usando un **Access Point TL‑WA901N** conectado por **Ethernet** al host (PC Rod). La VM `printsvr` y los clientes se conectan a PRINT‑LAN; el host conserva Wi‑Fi a **ASEISI** solo para Internet/descargas.

---

## 1) Resumen ejecutivo (qué buscamos)

* **Una red Wi‑Fi propia (PRINT‑LAN)** para demo/operación de impresión, **separada** de ASEISI.
* **Topología sin VPN:** AP dedicado + enlace Ethernet al host.
* La **VM `printsvr`** recibe IP por **bridge** a la NIC Ethernet (la del AP).
* **Epson L3250** y **PC Heber** se conectan a **PRINT‑LAN**.
* **CUPS/IPP** como protocolo de impresión; **SNMP** para monitoreo; **UFW** para hardening; **Nginx + FastAPI** para reportes.

---

## 2) Estado actual del Access Point (contexto)

**Equipo:** TP‑Link **TL‑WA901N/ND v2**
**Firmware:** 3.12.16 Build 120224 Rel.61005n
**Modo:** Access Point
**LAN IP:** `192.168.1.254/24`
**DHCP:** *habilitado* – pool `192.168.1.100 – 192.168.1.199` (lease 120 min)
**SSID:** `TP-LINK_E0525C`
**Canal:** 4
**Modo radio:** 11bgn mixed, 20/40 MHz
**Clientes:** 0 al momento del informe

> Observación: canal **4** no es óptimo (solapamiento). Conviene **1, 6** o **11** (20 MHz). También conviene **renombrar SSID**, **cambiar IP LAN** para evitar choques, y **endurecer seguridad** (WPA2‑PSK/AES, sin WPS).

---

## 3) Topología objetivo

```
             (Internet)
                 │
        Wi‑Fi ASEISI  (solo host)
                 │
            ┌────┴────┐
            │  PC Rod │  (host)
            └─┬───────┘
     Wi‑Fi ASEISI│   │Ethernet (no ICS/bridge a Internet)
                  │   │
                  │   └───────────┐
                                  │
                        TL‑WA901N (PRINT‑LAN)
                                  │  Wi‑Fi
               ┌──────────────────┼──────────────────┐
               │                  │                  │
           VM printsvr        Epson L3250          PC Heber
              (bridge a NIC Ethernet del host)
```

**Claves:**

* **PRINT‑LAN** y **ASEISI** **no** deben rutearse entre sí.
* El host **no** comparte Internet hacia PRINT‑LAN (sin ICS/NAT ni puente con Wi‑Fi ASEISI).
* Todo lo de impresión vive en PRINT‑LAN.

---

## 4) Plan de direccionamiento y servicios

### 4.1 Subred sugerida para PRINT‑LAN

* Subred: `192.168.50.0/24`
* AP (gateway/DHCP): `192.168.50.1`
* Pool DHCP: `192.168.50.100 – 192.168.50.199`
* Reservas DHCP:

  * `Epson L3250` → `192.168.50.10`
  * `printsvr` (VM) → `192.168.50.50`
  * `PC Heber` (si querés fijo) → `192.168.50.31`

> Cambiar la IP LAN del AP **de 192.168.1.254 a 192.168.50.1** evita colisiones con redes comunes y con ASEISI (`172.16.61.0/24`).

### 4.2 Puertos y políticas principales

* **CUPS/IPP**: 631/TCP (abierto solo dentro de PRINT‑LAN)
* **SNMP**: 161/UDP (consultas desde printsvr a Epson; opcional permitir desde PC Heber a printsvr)
* **SSH**: 22/TCP (solo admin)
* **Nginx/FastAPI**: 80/443 TCP (solo PRINT‑LAN)
* **Samba (opcional)**: 139/445 TCP (solo PRINT‑LAN)

### 4.3 Reglas UFW mínimas en `printsvr`

* `allow 22/tcp`, `allow 631/tcp`
* `allow 80,443/tcp` (si dashboard)
* `allow from 192.168.50.0/24 to any port 161 proto udp` (si vas a recibir SNMP)
* `deny incoming` (resto)

---

## 5) Configuración recomendada (paso a paso)

### 5.1 TL‑WA901N (PRINT‑LAN)

1. **Cambiar IP LAN** a `192.168.50.1/24` y reiniciar.
2. **DHCP ON**: pool `192.168.50.100–199`, lease 1–2 h; DNS → `1.1.1.1` o `192.168.50.1`.
3. **SSID:** `PRINT‑LAN` (visibilidad ON).
4. **Seguridad:** WPA2‑PSK (AES), clave fuerte; **WPS OFF**.
5. **Radio:** canal **1** o **6** o **11** (usar 20 MHz para menos interferencia).
6. **Reservas DHCP** por MAC (Epson/VM/Heber).
7. **Management:** cambiar usuario/clave admin; desactivar **Remote Management** por Wi‑Fi; permitir solo acceso por LAN si el firmware lo soporta.

### 5.2 PC Rod (host)

* Conexiones simultáneas:

  * **Wi‑Fi ASEISI** (Internet)
  * **Ethernet al AP** (PRINT‑LAN).
* **No habilitar**: “Compartir conexión a Internet (ICS)” ni “Bridge” entre las 2 NICs.
* Confirmar que la **VM** use **adaptador en modo *Bridged*** hacia la **NIC Ethernet** (la del AP).

### 5.3 VM `printsvr` (Ubuntu 24.04)

* Debe obtener IP **192.168.50.50** (por reserva).
* **CUPS**: `ImpresoraVirtual` (cuotas) + `EPSON_L3250` → `ipp://192.168.50.10/ipp/print`.
* **SNMP**: `snmpwalk -v2c -c public 192.168.50.10 1.3.6.1.2.1.43` (Printer‑MIB).
* **UFW**: reglas del punto 4.3.
* **Nginx + FastAPI** (opcional) como backend del dashboard.

### 5.4 Epson L3250

* Conectar a **SSID `PRINT‑LAN`** (no a ASEISI).
* Fijar **reserva DHCP** en el AP → `192.168.50.10`.
* Verificar que IPP esté habilitado; SNMP v1/v2c activo por defecto.

### 5.5 PC Heber y demás clientes

* Conectarse a **`PRINT‑LAN`**.
* Agregar impresora por **IPP** a `http://192.168.50.50:631/printers/ImpresoraVirtual` y/o `EPSON_L3250`.

---

## 6) Pruebas y validación

1. **Conectividad**: ping entre `printsvr`, Epson y Heber dentro de `192.168.50.0/24`.
2. **CUPS**: imprimir desde Heber a `ImpresoraVirtual` → ver archivo generado + `page_log`.
3. **Cuotas**: elevar páginas hasta superar el límite → CUPS rechaza el job.
4. **SNMP**: `snmpwalk` a la Epson (al menos variables de Printer‑MIB); registrar salida.
5. **Dashboard**: ver totales por usuario/cola/fecha y estado básico de impresora.
6. **Aislamiento**: comprobar que ASEISI y PRINT‑LAN no tienen ruteo entre sí (tráfico local aislado).

---

## 7) Riesgos y mitigaciones

* **Interferencia Wi‑Fi:** fijar canal 1/6/11 y 20 MHz; ubicar AP lejos del router ASEISI.
* **Choque de subredes:** usar `192.168.50.0/24` en el AP para evitar conflictos.
* **Pérdida de Internet en PRINT‑LAN:** por diseño está aislada; si necesitas paquetes, hazlo desde el host/ASEISI o temporalmente conecta la VM a ASEISI por NAT (no en demo).
* **Firmware antiguo del AP:** evitar funciones avanzadas; mantener seguridad (WPA2‑PSK, sin WPS).
* **DHCP duplicado:** **solo** el AP reparte DHCP en PRINT‑LAN.

---

## 8) Checklist rápido de puesta a punto

* [ ] AP en `192.168.50.1`, SSID `PRINT‑LAN`, canal 1/6/11, WPA2‑PSK, WPS OFF.
* [ ] DHCP activo en AP con reservas: Epson `.10`, printsvr `.20`, Heber `.31`.
* [ ] PC Rod: Wi‑Fi ASEISI (Internet) + Ethernet al AP (sin ICS/bridge).
* [ ] VM `printsvr`: bridge a NIC Ethernet; IP `.20`.
* [ ] CUPS: colas creadas, cuotas activas, `page_log` verificable.
* [ ] SNMP: lectura Printer‑MIB a Epson `.10`.
* [ ] UFW aplicado en `printsvr`.
* [ ] Clientes: impresión por IPP a `printsvr`.
* [ ] (Opcional) Dashboard en Nginx/FastAPI visible dentro de PRINT‑LAN.

---

## 9) Notas operativas para la demo

* Mantener **PRINT‑LAN** encendida antes de iniciar la VM.
* Verificar que la **VM** toma la IP reservada `.20`.
* Mostrar en vivo: **cuotas en CUPS**, **SNMP a Epson**, y **reporte** en el dashboard.
* Tener un **plan B**: cola `ImpresoraVirtual` si la Epson pierde Wi‑Fi.

---

## 10) Asignación Detallada de Direcciones IP en PRINT-LAN

### Red: 192.168.50.0/24

| Rango | Cantidad | Propósito | Dispositivos |
|-------|----------|----------|--------------|
| 192.168.50.1 | 1 | Gateway/DHCP (AP) | TL-WA901N |
| 192.168.50.2–.9 | 8 | Infraestructura/Gestión | Reservado |
| 192.168.50.10–.49 | 40 | Impresoras | Epson L3250 (.10) |
| 192.168.50.50–.59 | 10 | Servidores | VM printsvr (.50) |
| 192.168.50.60–.89 | 30 | Administración/Monitoreo | PC Rod (.60) |
| 192.168.50.90–.99 | 10 | Reserva técnica/Pruebas | |
| 192.168.50.100–.199 | 100 | Pool DHCP dinámico | PC Heber (DHCP) |
| 192.168.50.200–.254 | 55 | Expansión futura | |

---

## 11) Topología Actualizada y Configuración Final

### Dispositivos en PRINT-LAN

#### 1. Access Point (Gateway/DHCP Server)
- **Dispositivo:** TP-Link TL-WA901N v2
- **IP:** 192.168.50.1
- **Función:** Gateway, DHCP server, AP Wi-Fi
- **SSID:** PRINT-LAN
- **Clave Wi‑Fi:** PrintLAN2025!
- **Canal:** 6 (recomendado, optimiza interferencia)
- **Seguridad:** WPA2-PSK/AES (sin WPS)
- **DHCP Pool:** 192.168.50.100–.199 (lease 2h)

#### 2. Impresora Física
- **Dispositivo:** Epson L3250
- **MAC Address:** 64-c6-d2-8c-57-7e
- **IP Reservada:** 192.168.50.10
- **Protocolo:** IPP Everywhere (IPP)
- **SNMP:** v1/v2c activo, community "public"
- **Conexión:** Wi-Fi PRINT-LAN

#### 3. Servidor de Impresión (VM)
- **Dispositivo:** debian-printsvr (VirtualBox)
- **MAC Address (Bridge Mode):** `08:00:27:cf:38:61` ⚠️ **Esta es la MAC en modo Bridge**
- **IP Reservada:** 192.168.50.50
- **Conexión:** Bridge a Ethernet del host
- **Nota:** Configurar reserva DHCP en el AP usando esta MAC para asignar automáticamente la IP 192.168.50.50
- **Servicios:**
  - CUPS (puerto 631/TCP)
  - FastAPI/Uvicorn (puerto 8000/TCP → proxy Nginx)
  - Nginx (puerto 80/TCP)
  - SNMP agent (puerto 161/UDP)
  - SSH (puerto 22/TCP)

#### 4. Host (PC Rod)
- **Dispositivo:** Lenovo Legion 5 15AHP10
- **MAC Ethernet:** A4-43-8C-FB-AB-D5
- **MAC Wi-Fi:** A4-43-8C-FB-AB-D4
- **IP Ethernet (PRINT-LAN):** 192.168.50.60 (dinámico o manual)
- **IP Wi-Fi (ASEISI):** 172.16.61.x (asignada por campus)
- **Conexión Ethernet:** Al AP TL-WA901N (puente)
- **Conexión Wi-Fi:** A ASEISI (solo Internet)

#### 5. Cliente (PC Heber)
- **Dispositivo:** Computadora del estudiante
- **IP Asignada:** 192.168.50.100–.199 (DHCP dinámico)
- **Conexión:** Wi-Fi PRINT-LAN
- **Acceso:** Impresoras por IPP

---

## 12) Flujos de Tráfico y Conectividad

### Diagrama de Conexiones
```
                    (Internet)
                        ↓
                   Wi-Fi ASEISI
                        ↓
    ┌───────────────────┴─────────────────────┐
    │                                          │
PC Rod [WiFi: 172.16.61.x]                   │
    │                                          │
    │ Ethernet: 192.168.50.60                │
    │                                          │
    └──────┬─────────────────────────────────┘
           │
    TL-WA901N (192.168.50.1)
    ┌──────┬──────────────────────────┐
    │      │                          │
    │      └─ WiFi (PRINT-LAN)       │
    │         ├─ Epson (192.168.50.10)
    │         ├─ PC Heber (DHCP 192.168.50.100–.199)
    │         └─ [Otras clientes]
    │
  Bridge
    │
VM printsvr (192.168.50.50)
    ├─ CUPS (631/TCP)
    ├─ FastAPI/Uvicorn (8000/TCP)
    ├─ Nginx proxy (80/TCP)
    ├─ SNMP agent (161/UDP)
    └─ SSH (22/TCP)
```

### Tráfico de Datos

1. **Impresiones desde PC Heber:**
   - PC Heber (192.168.50.100–.199) → Epson L3250 (192.168.50.10) [IPP/Wi-Fi]
   - O PC Heber → VM printsvr (192.168.50.50) → CUPS [IPP/Ethernet]

2. **Monitoreo SNMP:**
   - VM printsvr (192.168.50.50) → Epson L3250 (192.168.50.10) [SNMP v2c/UDP]

3. **Dashboard Web:**
   - PC Rod (192.168.50.60) → Nginx en VM (192.168.50.50:80) [HTTP/TCP]
   - PC Heber (DHCP) → Nginx en VM (192.168.50.50:80) [HTTP/TCP]

4. **Administración SSH:**
   - PC Rod (192.168.50.60) → VM printsvr (192.168.50.50:22) [SSH/TCP]

---

## 13) Configuración DHCP en el AP

### Reservas Estáticas

```
Dispositivo         MAC Address           IP Reservada    Nombre Host
─────────────────────────────────────────────────────────────────────
TL-WA901N           [AP]                  192.168.50.1    print-lan
Epson L3250         64-c6-d2-8c-57-7e     192.168.50.10   epson-L3250
VM printsvr         08:00:27:cf:38:61     192.168.50.50   printsvr
PC Rod [Ethernet]   A4-43-8C-FB-AB-D5     192.168.50.60   pc-rod
```

### Pool Dinámico DHCP
- **Rango:** 192.168.50.100–.199
- **Lease Time:** 2 horas
- **DNS:** 192.168.50.1 (o 1.1.1.1 si el AP lo permite)
- **Gateway:** 192.168.50.1
- **Clientes Típicos:** PC Heber y otros dispositivos

---

## 14) Reglas de Firewall (UFW en VM)

```bash
# Permitir acceso desde PRINT-LAN
sudo ufw allow from 192.168.50.0/24 to any port 22 proto tcp   # SSH
sudo ufw allow from 192.168.50.0/24 to any port 631 proto tcp  # CUPS
sudo ufw allow from 192.168.50.0/24 to any port 80 proto tcp   # Nginx
sudo ufw allow from 192.168.50.0/24 to any port 161 proto udp  # SNMP

# Denegar todo lo demás
sudo ufw default deny incoming
sudo ufw default allow outgoing

# Habilitar
sudo ufw enable
```

---

## 15) Plan de Implementación (Fase Bridge)

### Paso 1: Configurar Access Point (MANUAL)
- [ ] Conectar TL-WA901N por Ethernet
- [ ] Acceder a web admin (http://192.168.0.1 actualmente)
- [ ] Cambiar IP LAN a 192.168.50.1
- [ ] Cambiar SSID a "PRINT-LAN"
- [ ] Configurar clave Wi‑Fi: `PrintLAN2025!`
- [ ] Cambiar canal a 6 (o 1, o 11)
- [ ] Habilitar DHCP con pool 192.168.50.100–.199
- [ ] Crear reservas DHCP para Epson y VM
- [ ] Cambiar seguridad a WPA2-PSK/AES, deshabilitar WPS
- [ ] Guardar y reiniciar

### Paso 2: Cambiar VM a Bridge (VirtualBox)
- [ ] Apagar VM `debian-printsvr`
- [ ] Configuración → Red → Adaptador 1
- [ ] Modo: NAT → Bridge
- [ ] Interfaz: Ethernet (la conexión al AP)
- [ ] Guardar

### Paso 3: Conectar Host por Ethernet
- [ ] Conectar cable Ethernet del host al AP
- [ ] Esperar a que obtenga IP (192.168.50.60)
- [ ] Verificar con `ipconfig` (Windows) o `ip addr` (Linux)

### Paso 4: Iniciar VM y Verificar
- [ ] Encender VM
- [ ] Esperar a que obtenga IP 192.168.50.50
- [ ] Probar conexión SSH: `ssh roderick@192.168.50.50`
- [ ] Verificar conectividad: `ping 192.168.50.10` (Epson)

---

**Conclusión:** Con el TL-WA901N como AP dedicado en 192.168.50.0/24, la VM `printsvr` en bridge a su Ethernet con IP 192.168.50.50, y DHCP gestionando clientes dinámicos (192.168.50.100–.199), se obtiene una **red de impresión controlada, aislada y estable**, cumpliendo los requisitos de **CUPS, cuotas, monitoreo SNMP** y **servidor de reportes**, sin depender de VPN ni de políticas del campus.