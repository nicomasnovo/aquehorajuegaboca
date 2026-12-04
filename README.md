# ¿A qué hora juega Boca?

Proyecto independiente hecho por hinchas para hinchas. Consultá próximos partidos, resultados, calendario, competiciones, posiciones y trofeos de Boca Juniors.

**Web:** https://nicomasnovo.github.io/aquehorajuegaboca/

## Arquitectura

Next.js, React y TypeScript. Exportación estática en GitHub Pages, sin servidor propio ni base de datos.

```mermaid
flowchart TD
    E[ESPN] --> S[Sincronizador Node.js]
    P[SportScore] --> S
    S --> J[JSON en GitHub]
    J --> W[Web Next.js]
    J --> G[GitHub Pages: copia de respaldo]
    G --> W
    W --> C[localStorage: último snapshot]
    SW[Service Worker: archivos estáticos] --> W
```

ESPN es la fuente principal; SportScore complementa datos cuando se pueden verificar coincidencias. La web consulta los JSON del repositorio, no los proveedores directamente. Si falla esa lectura, intenta los JSON publicados en Pages y conserva la última carga válida.

## Desarrollo local

Requisitos: Node.js 22.13+ y pnpm (versión declarada en package.json).

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

Abrir http://localhost:3000.

```sh
pnpm test
pnpm lint
```

Para reproducir la exportación de Pages en una shell POSIX:

```sh
GITHUB_PAGES=true NEXT_PUBLIC_BASE_PATH=/aquehorajuegaboca pnpm build
node scripts/build-offline.mjs
```

El resultado queda en `out/`. El modo offline requiere servir esa exportación bajo su base path, en HTTPS o localhost; no se activa en desarrollo.

## Estructura

| Ruta | Responsabilidad |
|---|---|
| app/BocaAppRefactored.tsx | Coordinación de vistas y navegación |
| app/pages/ | Inicio, calendario y competiciones |
| app/components/ | Componentes, trofeos, banner y registro PWA |
| app/hooks/ | Datos, reloj, zona horaria e instalación |
| app/utils/ | Utilidades y validación de caché |
| scripts/ | Sincronización, campeonatos y generación offline |
| public/data/ | Historial, estado y celebración |
| tests/ | Pruebas con Node.js y respuestas simuladas |
| .github/workflows/ | Automatización y publicación |

## Actualización y publicación

La sincronización programada se ejecuta una vez al día a las 09:00 UTC. Para actualizar manualmente, usar **Actions → Actualizar datos de Boca → Run workflow**. Un merge a master normalmente dispara la sincronización y publicación; no es necesario ejecutar otro Action manualmente.

## Modo offline

Después de una visita online exitosa y de instalarse el Service Worker, la aplicación puede abrir sus tres vistas sin conexión. Los archivos estáticos se guardan en Cache Storage y el último snapshot válido en localStorage. Al recuperar conexión intenta actualizar los datos. Los escudos externos pueden no estar disponibles offline.

## Documentación

- [Operación y solución de problemas](DATA_SETUP.md)
- [Decisiones de arquitectura](docs/decisions/README.md)
- [Plan histórico de refactorización](docs/REFACTOR_PLAN.md)

## Alcance y limitaciones

No es un servicio de resultados en tiempo real. Los proveedores son externos, sin garantía de cobertura ni estabilidad. El historial es acumulativo, no exhaustivo. Las posiciones, goles, estadísticas y campeones dependen de la información disponible y de las validaciones del sincronizador. Algunas competiciones son opcionales y el diagrama tiene valores de respaldo para 2026.

Proyecto no afiliado a Boca Juniors, ESPN ni SportScore. Confirmar horarios y resultados con fuentes oficiales.
