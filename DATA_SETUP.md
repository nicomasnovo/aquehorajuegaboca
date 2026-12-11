# Operación y datos

## Fuentes

ESPN utiliza endpoints públicos no oficiales de scoreboard, summary y standings. No requiere clave. Se consultan seis meses calendario desde el mes correspondiente a 21 días antes de la ejecución.

Competiciones principales: Liga Argentina, Copa Argentina, Libertadores y Sudamericana. Opcionales: Supercopa Argentina, Trofeo de Campeones, Supercopa Internacional, Recopa de Campeones, Recopa Sudamericana, Intercontinental FIFA y Mundial de Clubes FIFA. Los identificadores opcionales son candidatos, no cobertura garantizada.

SportScore complementa encuentros, goles, estadísticas, escudos y, cuando hay evidencia suficiente de temporada y resultado, tablas y trofeos. No reemplaza marcadores ESPN ya finalizados. Si falla ESPN, puede guardar mejoras parciales sobre un snapshot de la misma temporada, pero el Action sigue informando fallo.

## Archivos

| Archivo | Contenido |
|---|---|
| public/data/boca.json | Partidos acumulados, competiciones, posiciones y trofeos |
| public/data/sync-status.json | Estado de sincronización, fecha, errores y cobertura reportada |
| public/data/champion.json | Celebración de campeonato |
| public/data-config.json | URL base de lectura de datos |

La URL base apunta a raw.githubusercontent.com del repositorio master. Los JSON incluidos en Pages son el respaldo. No se requieren API_FOOTBALL_KEY ni BOCA_SYNC_ENABLED.

## GitHub Actions

| Workflow | Cuándo usarlo |
|---|---|
| Actualizar datos de Boca | Diario a las 09:00 UTC o manual para refrescar datos |
| Build y publicar web | Push a master (salvo cambios exclusivos de los JSON ignorados), manual o después de una sincronización/detección exitosa |
| Detectar campeonato de Boca | Manual para comprobar una celebración; la sincronización normal también ejecuta el detector si ESPN tuvo éxito |

La actualización ejecuta tests, sincroniza, detecta campeonatos y guarda los JSON mediante un commit. Al finalizar exitosamente, `workflow_run` dispara **Build y publicar web**, que toma el snapshot actualizado de `master` y publica Pages. Aunque el push del sincronizador solo cambie JSON, el deploy no depende de ese evento `push`: depende de la finalización exitosa del workflow de actualización. El despliegue por push no relacionado o ejecución manual llama al sincronizador y puede publicar el último snapshot válido si este falla. Un fallo de sincronización independiente no dispara una publicación exitosa de Pages.

Configurar Settings → Pages → Source: GitHub Actions, el entorno github-pages y permisos de escritura de contenido. El despliegue valida el snapshot, genera la exportación Next.js y el Service Worker, comprueba archivos esenciales y publica un artefacto único por ejecución.

## Diagnóstico

- Datos antiguos: revisar el último Action, sync-status.json y updatedAt de boca.json. La lectura directa del repositorio no necesita un nuevo deploy para reflejar cambios.
- HTTP_ERROR / NETWORK_ERROR / INVALID_RESPONSE / EMPTY_RESPONSE: revisar logs y disponibilidad del proveedor. No borrar el historial.
- Error de publicación: revisar build, artefacto, permisos y entorno github-pages. La web previamente publicada puede seguir disponible.
- Sin conexión: tras una visita online exitosa, comprobar inicio, calendario y competiciones offline; reconectar y verificar que desaparezca el aviso. No se garantiza la disponibilidad de imágenes externas.
- Campeón ausente: revisar champion.json y los logs del detector; el banner y el diagrama de trofeos tienen propósitos distintos.

## Comandos locales

```sh
pnpm test
node scripts/sync-boca.mjs
node scripts/detect-champion.mjs
```

Los dos últimos comandos consultan proveedores reales y pueden modificar los JSON locales. Revisar el diff antes de hacer commit. Los tests usan mocks y no garantizan cobertura real. No hay polling de resultados en vivo ni nuevos reintentos automáticos de publicación.
