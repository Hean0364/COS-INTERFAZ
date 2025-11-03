# Guía Rápida para LLMs

## Máquina Virtual
- **Nombre**: "debian-printsvr"
- **SO**: Debian (64-bit)
- **Estado**: Apagada (poweroff) - Usar MCP para iniciar
- **UUID**: 19da345e-d7c9-4a6a-91c4-4fd475af04c8
- **IP/Acceso**: NAT puerto 2222 → guest:22
- **Snapshot**: "Pre Instalación" (disponible)

## Conexión SSH
```bash
# Sin contraseña (requiere llave configurada)
ssh -p 2222 -i ~/.ssh/id_rsa_printsvr roderick@127.0.0.1
```

Recuerda que NO puedes entrar con contraseña, debido a que la terminal interactiva NO está disponible desde tu entorno de Cursor.

## Inicio de VM
```bash
# Antes de conectar por SSH, iniciar la VM
"Start the debian-printsvr VM"
```

## MCP (VirtualBox Control)
- **Servidor**: vboxmcp
- **Comando**: `python -m vboxmcp`
- **Funciones**: Control completo de VMs VirtualBox (start/stop/create/clone/snapshots)
- **Configurado en**: `.cursor/mcp.json`

## Comandos MCP Útiles
```bash
# Control de VM
"Start the debian-printsvr VM"
"Stop the debian-printsvr VM"
"Get info about the debian-printsvr VM"
"List all virtual machines"

# Snapshots
"Create a snapshot of debian-printsvr named 'backup'"
"Restore debian-printsvr to snapshot 'Pre Instalación'"
```

## Archivos Importantes
- `Credenciales.md` - Credenciales del sistema
- `PLAN_INSTALACION_VBOXMCP.md` - Guía de instalación
- `ssh-legacy/` - Scripts de conexión SSH
- `problemas-y-soluciones.md` - Problemas encontrados y soluciones implementadas
- `scripts/parse_epson_st2.py` - Parser para frames @BDC ST2 de Epson (SNMP propietario)

## Scripts Útiles
- **`scripts/parse_epson_st2.py`**: Parsea frames binarios @BDC ST2 de impresoras Epson para extraer contadores de páginas y niveles de tinta cuando los OIDs estándar no están disponibles.
  - Ver documentación en `problemas-y-soluciones.md`
  - Referencia técnica en `guides/teoria-snmp-mibs.md` sección 8

---

**Última actualización:** 31/10/2025 - Agregado parser para frames ST2 de Epson
