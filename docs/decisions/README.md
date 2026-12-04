# Decisiones de arquitectura (ADR)

Registro vigente al 3 de diciembre de 2026. Para operación, consultar [DATA_SETUP.md](../../DATA_SETUP.md).

| ADR | Decisión | Estado |
|---|---|---|
| 001 | ESPN como proveedor principal no oficial | Adoptada |
| 002 | JSON acumulativo versionado en Git | Adoptada |
| 003 | GitHub Actions y Pages, sincronización diaria | Adoptada |
| 004 | Posiciones y competiciones adicionales según cobertura | Adoptada |
| 005 | Retiro de API-Football como proveedor activo | Adoptada |
| 006 | Componentes, hooks y utilidades separados | Adoptada |
| 007 | Validación manual y timeout de lectura de 15 s | Adoptada |
| 008 | Next.js nativo y exportación estática | Adoptada |
| 009 | SportScore como fuente complementaria | Adoptada |
| 010 | PWA con caché de archivos y snapshot local | Adoptada |
| 011 | Resiliencia sencilla, sin infraestructura adicional | Adoptada |

## Datos (001, 002, 004, 005, 009)

API-Football Free restringía partidos actuales; se eligió ESPN sin credenciales. Se consultan meses calendario, se normalizan encuentros y se conserva el historial por ID. SportScore puede completar información faltante con comprobaciones de equipos, fechas, competición y marcador; las tablas y trofeos de respaldo requieren evidencia de temporada. No se garantiza cobertura completa ni ausencia de duplicados entre proveedores. Los slugs opcionales y las respuestas externas pueden cambiar. Revisar términos de uso antes de ampliar el proyecto.

## Publicación (003, 008, 011)

Next.js reemplazó la infraestructura heredada de Vinext/Vite/Sites. GitHub Actions sincroniza diariamente a las 09:00 UTC y Pages aloja la exportación estática. La web lee JSON del repositorio y usa la copia publicada como respaldo. Los fallos de proveedor no deben borrar el historial; un fallo independiente de sincronización sigue siendo visible en Actions. Se mantiene una validación básica antes de publicar, sin duplicar tests ni añadir reintentos de Git con rebase.

## Aplicación (006, 007, 010)

La lógica se separa en componentes, hooks, tipos y utilidades. La lectura usa timeout y validación de esquema sin incorporar Zod. El Service Worker generado durante el build guarda archivos estáticos versionados; localStorage conserva el último snapshot válido. La aplicación intenta actualizar al reconectar y muestra avisos comprensibles. La primera visita requiere conexión y los recursos externos no están garantizados offline.

## Criterio de mantenimiento

Priorizar cambios pequeños, pruebas con Node.js y un único flujo de publicación. No incorporar servidores, bases de datos, polling en vivo ni frameworks adicionales sin una necesidad concreta.
