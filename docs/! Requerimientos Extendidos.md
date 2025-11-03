El presente es Proyecto de la materia de Comunicaciones 1 de la UES. Se debe de configurar un servidor de impresión a través de una VM usando CUPS + Samba.

# 📋 Requerimientos Adicionales del Ingeniero para Mejor Calificación

**Proyecto:** Servidor de Impresión CUPS + Samba  
**Contexto:** Mejoras adicionales sugeridas por el ingeniero evaluador

---

## 🎯 Resumen de Requerimientos (Traducido)

1. **📊 Monitoreo SNMP con MIBs de Impresora**
2. **🔐 Seguridad SNMP (con diferentes niveles de ponderación)**
3. **📈 Servidor de Reportes Avanzado (con auditoría de impresiones)**

---

## 1️⃣ Monitoreo SNMP - Leer MIBs de la Impresora

### ¿Qué significa?

Implementar **SNMP (Simple Network Management Protocol)** para monitorear la impresora.

- **MIB (Management Information Base)**: Base de datos que contiene información sobre la impresora
- **SNMP**: Protocolo para consultar información de dispositivos de red

### ¿Qué hay que hacer?

1. Instalar y configurar un agente SNMP en el servidor
2. Configurar la impresora para responder consultas SNMP (si soporta)
3. Leer contadores MIB de la impresora (páginas impresas, errores, estado, etc.)
4. Mostrar esta información de forma legible

### Niveles de Implementación:

#### ✅ **Básico (Solo mostrar contadores MIB)**
- Leer contadores básicos de SNMP
- Mostrar número de páginas, estado de la impresora
- **Ponderación:** Media

#### ⭐ **Avanzado (Mostrar páginas + Servidor de reportes)**
- Leer contadores MIB (páginas impresas)
- Montar un pequeño servidor web (HTTP) que muestre:
  - Cuántas páginas imprimió cada usuario
  - Qué documento imprimió cada usuario
  - Reporte histórico
- **Ponderación:** Alta

---

## 2️⃣ Seguridad SNMP - Niveles de Ponderación

### ¿Qué significa?

Se menciona **SNMP** (no "SMP"). Está evaluando la **seguridad** de la implementación SNMP.

### Niveles de Ponderación (de menor a mayor):

#### ❌ **Nivel 1: Solo "public" (Sin Seguridad)**
- Comunidad SNMP = `public` (estándar)
- Sin contraseña
- Sin autenticación
- **Ponderación:** ⚠️ Baja (demuestra falta de seguridad)

#### ⚠️ **Nivel 2: Solo Contraseña**
- Comunidad SNMP con contraseña básica
- Autenticación simple
- **Ponderación:** Media

#### ⭐ **Nivel 3: SNMPv3 con Grupos y VLANs (ALTA PONDERACIÓN)**
Se dice que si implementas:
- ✅ Crear grupos SNMP personalizados
- ✅ Cambiar contraseñas seguras
- ✅ Simular VLANs (dos redes distintas)
- ✅ Configurar un router por en medio
- **Ponderación:** ⭐ **ALTA** (máxima calificación)

**Esto significa:**
1. **SNMPv3** con autenticación y encriptación
2. **Grupos SNMP** personalizados con permisos específicos
3. **Topología avanzada:**
   ```
   Red 1 (192.168.1.0/24) ── Router ── Red 2 (192.168.2.0/24)
        [Cliente]                      [Servidor+Impresora]
   ```
4. Aislar tráfico SNMP entre VLANs
5. Configurar el router como puente/filtro

---

## 3️⃣ Servidor de Reportes - Auditoría de Impresiones

### ¿Qué significa?

No solo mostrar contadores MIB, sino crear un **sistema de auditoría completo**.

### Implementación Mínima:
```
Solo mostrar: Contadores MIB (páginas, errores, etc.)
```

### Implementación Avanzada (Recomendada):
```
1. Leer contadores MIB de la impresora
2. Combinar con logs de CUPS (page_log)
3. Montar servidor web simple (nginx/apache + PHP/Python)
4. Mostrar dashboard web con:
   - Total de páginas por usuario
   - Qué documento imprimió cada usuario
   - Fecha y hora de cada impresión
   - Costo total (si aplica)
```

### Ejemplo de Dashboard Web:

**URL:** `http://192.168.50.50/reportes` ✅ (IP actualizada - PRINT-LAN)

**Vista del Reporte:**
```
┌─────────────────────────────────────────────┐
│       REPORTE DE IMPRESIONES                 │
├─────────────────────────────────────────────┤
│ Usuario: rodrigo                             │
│ Total Páginas: 45                            │
│ Costo Total: $2.25                           │
│                                              │
│ Historial:                                   │
│ 2024-12-15 10:30 - documento1.pdf (5 págs)  │
│ 2024-12-15 14:20 - informe.docx (10 págs)   │
│ 2024-12-16 09:15 - tarea.pdf (30 págs)      │
└─────────────────────────────────────────────┘
```

---

## 📝 Resumen de lo solicitado

### Para Obtener Mejor Calificación:

1. ✅ **SNMP Básico:**
   - Instalar `snmpd` en el servidor
   - Configurar agente SNMP
   - Leer MIBs de la impresora
   - Mostrar contadores

2. ⭐ **SNMP Avanzado (MÁXIMA PONDERACIÓN):**
   - SNMPv3 con autenticación
   - Crear grupos SNMP personalizados
   - Configurar VLANs (dos redes distintas)
   - Router entre las dos redes
   - Aislar tráfico SNMP

3. 📊 **Servidor de Reportes:**
   - No solo contadores MIB
   - Servidor web que muestre:
     - Cuántas páginas por usuario
     - Qué imprimió cada usuario
     - Historial completo

---

## 📚 Conceptos Técnicos Básicos

### SNMP (Simple Network Management Protocol)
- **Protocolo:** UDP puerto 161
- **Versiones:** v1, v2c, v3
- **Uso:** Monitoreo de dispositivos de red

### MIB (Management Information Base)
- **Definición:** Base de datos jerárquica con información del dispositivo
- **Ejemplos:** Páginas impresas, nivel de tinta, errores, estado

### SNMPv3 (Versión Segura)
- **Características:** Autenticación y encriptación
- **Grupos:** Control de acceso basado en grupos de usuarios
- **Recomendado:** Para entornos de producción

### VLAN (Virtual LAN)
- **Concepto:** Red lógica separada dentro de una red física
- **Implementación:** Dos subredes distintas (192.168.1.0/24 y 192.168.2.0/24)
- **Router:** Dispositivo que conecta ambas redes

---

**Nota:** Estos requerimientos son **adicionales** y buscan demostrar conocimiento avanzado en:
- Monitoreo de red (SNMP)
- Seguridad de protocolos
- Auditoría y reportes
- Arquitectura de red avanzada

**Todo esto suma puntos a la calificación final del proyecto.**

