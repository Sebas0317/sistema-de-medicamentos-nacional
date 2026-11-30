# SNSDM — Sistema Nacional de Seguimiento y Disponibilidad de Medicamentos

Plataforma web para el seguimiento, disponibilidad y trazabilidad de medicamentos en Colombia, con integración en vivo de **Datos Abiertos (INVIMA, SISMED, REPS)**, rutas reales en mapa, verificación por código QR y arquitectura modular.

[![Demo en vivo](https://img.shields.io/badge/Demo-Vercel-111827?style=flat-square&logo=vercel&logoColor=white)](https://sistema-de-medicamentos-nacional.vercel.app)
[![Figma](https://img.shields.io/badge/Prototipo-Figma-0ACF83?style=flat-square&logo=figma&logoColor=white)](https://www.figma.com/design/tfkhWfMoKbrxcA63MGrYQs/METODOGO?m=auto&t=1yK5kL3ufluJYwrb-1)
[![React 18](https://img.shields.io/badge/React-18.3-2563EB?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![Vite 6](https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![Vitest](https://img.shields.io/badge/Tests-Vitest-16A34A?style=flat-square&logo=vitest&logoColor=white)](https://vitest.dev/)
[![Licencia MIT](https://img.shields.io/badge/Licencia-MIT-6B7280?style=flat-square)](LICENSE)

> **Demo desplegada:** [sistema-de-medicamentos-nacional.vercel.app](https://sistema-de-medicamentos-nacional.vercel.app)  
> **Prototipo inicial en Figma (METODOGO):** [Ver pantallas de diseño](https://www.figma.com/design/tfkhWfMoKbrxcA63MGrYQs/METODOGO?m=auto&t=1yK5kL3ufluJYwrb-1)

---

## Contexto y alcance

Cuando un paciente en Colombia sale de consulta con una fórmula médica, suele encontrarse con el mismo problema: no sabe en qué farmacia hay existencias reales, tiene que desplazarse entre varias sedes o esperar autorizaciones manuales de la EPS sin trazabilidad clara. Al mismo tiempo, farmacias y proveedores operan con inventarios desconectados y sin alertas tempranas de desabastecimiento.

**SNSDM** modela en una sola aplicación web el flujo completo entre **pacientes, EPS, farmacias, proveedores y administradores**, combinando datos reales de APIs públicas colombianas con simulación operativa de inventario, reservas, autorizaciones y entregas.

**Alcance actual:**
- **Conectado en vivo:** catálogo oficial **INVIMA (CUM)**, precios públicos **SISMED**, directorio de prestadores habilitados **REPS** (`datos.gov.co`), geolocalización GPS del navegador, rutas reales trazadas con **OSRM** y autocompletado de direcciones colombianas vía **Nominatim**.
- **Simulado en cliente (listo para backend):** inventario por farmacia, reservas, autorizaciones EPS y entregas corren en Zustand con persistencia local; el proyecto incluye en `supabase/schema.sql` el esquema relacional PostgreSQL con políticas RLS y Realtime para migrar a producción multiusuario.

---

## Portales por rol y funcionalidades

| Rol | Funcionalidades principales |
| --- | --- |
| **Paciente** | Login con contraseña u OTP (`1234` por correo, SMS o WhatsApp); consulta en red local con **stock reservado atómico**, **catálogo INVIMA en vivo** y **precios SISMED en COP**; sugerencia de **equivalentes genéricos por código ATC**; **lista de espera automática** cuando un medicamento está agotado; reservas con **código QR verificable**; domicilio con autocompletado Nominatim; mapa Leaflet con **GPS real + rutas OSRM** (carro / a pie) + directorio **REPS en vivo**; historial clínico y extensión de fórmulas vencidas. |
| **EPS** | Dashboard de indicadores, aprobación o rechazo de autorizaciones con motivo obligatorio (liberando el stock reservado en caso de rechazo) y extensión de fórmulas vencidas por 90 días. |
| **Farmacia** | Gestión de inventario con semáforo e historial de movimientos, validación de entregas por **código QR del paciente**, soporte para **entregas parciales ("pendientes")** con seguimiento del saldo restante, comprobante PDF con QR incrustado y registro de fallos. |
| **Proveedor** | Monitoreo predictivo con **días de cobertura estimados** (`stock disponible / consumo diario`), alertas de desabastecimiento inminente, registro de lotes validado con Zod (disparando avisos automáticos a pacientes en lista de espera) y chat con farmacias. |
| **Administrador** | Panel de métricas globales, reportes interactivos exportables en PDF, CSV (Excel) e imagen PNG con filtro de fechas, y registro de auditoría exportable con protección contra inyección de fórmulas CSV. |

Funciones transversales: **PWA instalable** (`manifest.webmanifest` + Service Worker), **panel de accesibilidad** (escala de texto `A / A+ / A++` y modo de alto contraste), modo oscuro persistente, selector de color de acento, notificaciones en tiempo real y perfil.

---

## Arquitectura y diseño (UML)

El diseño parte de metodología **Scrum** (15 historias de usuario, 10 casos de uso y 14 requisitos funcionales) y principios **SOLID**, separado en 10 paquetes de dominio. En código, el estado global está modularizado en slices (`src/store/slices/`) que reflejan directamente estos dominios y los portales se cargan bajo demanda con `React.lazy` + `manualChunks`.

![Diagrama de paquetes SNSDM](docs/diagrams/paquetes.png)

<details>
<summary>Ver Diagrama de Clases</summary>

![Diagrama de clases SNSDM](docs/diagrams/clases.png)

</details>

<details>
<summary>Ver Diagrama de Secuencia (búsqueda, autorización EPS y entrega)</summary>

```mermaid
sequenceDiagram
  actor Paciente
  participant Sistema
  participant Autorizacion as Autorización
  participant EPS
  participant Entrega

  Paciente->>Sistema: Buscar medicamento
  Sistema-->>Paciente: Stock disponible
  Paciente->>Sistema: Crear reserva (bloqueo de stock + QR)
  opt Requiere autorización EPS
    Sistema->>Autorizacion: Solicitar autorización
    Autorizacion->>EPS: Verificar cobertura
    EPS-->>Autorizacion: Cobertura aprobada
    Autorizacion-->>Sistema: Autorización aprobada
  end
  Sistema-->>Paciente: Reserva confirmada + código QR
  Sistema->>Entrega: Asignar entrega
  Entrega-->>Sistema: Entrega lista / confirmada
  Sistema-->>Paciente: Comprobante de entrega
```

</details>

<details>
<summary>Ver Mapa de Historias de Usuario por actor</summary>

![Mapa de historias de usuario SNSDM](docs/diagrams/historias-usuario.png)

</details>

---

## APIs públicas integradas

| Servicio | Endpoint / Proveedor | Uso en SNSDM |
| --- | --- | --- |
| **INVIMA — Medicamentos Vigentes (CUM)** | `datos.gov.co/resource/i7cb-raxc.json` | Consulta en vivo de registros sanitarios vigentes, CUM, ATC, principio activo y titular. |
| **SISMED — Precios de Medicamentos** | `datos.gov.co/resource/3he6-m866.json` | Referencia de precios mínimo, promedio y máximo en pesos colombianos (COP). |
| **REPS — Prestadores Habilitados** | `datos.gov.co/resource/b4dp-ximh.json` | Directorio real de IPS y sedes de salud por municipio en Colombia. |
| **OSRM Routing** | `router.project-osrm.org` | Trazado de rutas reales sobre Leaflet con distancia vial y tiempo estimado (carro / a pie). |
| **Nominatim (OpenStreetMap)** | `nominatim.openstreetmap.org` | Autocompletado de direcciones en Colombia para reservas a domicilio. |

---

## Cómo ejecutar el proyecto

Requisitos: **Node.js 18+** y **npm**.

```bash
git clone https://github.com/Sebas0317/sistema-de-medicamentos-nacional.git
cd sistema-de-medicamentos-nacional
npm install
npm run dev
```

Se levanta en `http://localhost:5173`.

### Scripts disponibles

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Inicia el servidor de desarrollo con Vite |
| `npm run build` | Genera el bundle de producción con code splitting en `dist/` |
| `npm run preview` | Sirve localmente el build de producción |
| `npm test` | Ejecuta la suite de pruebas unitarias, de servicios y de componentes con Vitest |
| `npm run test:watch` | Ejecuta Vitest en modo observación |
| `npm run share` | Expone el puerto `5173` con ngrok para pruebas en otros dispositivos |

---

## Credenciales de prueba

Todas las cuentas vienen precargadas en `src/data/mockUsuarios.js`:

| Rol | Usuario / Documento | Contraseña | Notas |
| --- | --- | --- | --- |
| **Paciente** | `1020345678` | `paciente123` | Afiliado a EPS Sanitas (`eps1`). También acepta OTP con código `1234`. |
| **EPS** | `eps@sanitas.com` | `eps123` | También disponibles `eps@sura.com`, `eps@nuevaeps.com`, `eps@coomeva.com`, `eps@compensar.com`. |
| **Farmacia** | `farmacia@audifarma.com` | `farmacia123` | También disponibles `cruzverde`, `farmaservice`, `colsubsidio` y `pasteur`. |
| **Proveedor** | `proveedor@medifarma.com` | `proveedor123` | También disponible `proveedor@lafrancol.com`. |
| **Admin** | `admin@snsdm.gov.co` | `admin123` | Acceso a métricas globales, reportes y auditoría. |

---

## Estructura del proyecto

```text
├── .github/workflows/ci.yml   # CI automático (npm test + npm run build)
├── docs/diagrams/             # Diagramas UML del proyecto (paquetes, clases e historias)
├── public/                    # Manifest PWA, icono SVG y Service Worker (sw.js)
├── supabase/schema.sql        # Esquema PostgreSQL + RLS + Realtime listo para producción
├── src/
│   ├── __tests__/             # Suite de pruebas unitarias, de servicios y componentes (Vitest)
│   ├── components/            # Componentes compartidos y por rol (Navbar con accesibilidad, Modal, Chat...)
│   ├── data/                  # 12 archivos de datos mock con integridad referencial validada
│   ├── hooks/                 # useInventarioAlerts y useRelativeTime
│   ├── pages/                 # Vistas lazy-loaded por portal: paciente, eps, farmacia, proveedor, admin y shared
│   ├── routes/                # AppRouter.jsx con code splitting y rutas protegidas por rol
│   ├── schemas/               # Esquemas de validación en tiempo de ejecución (Zod)
│   ├── services/              # Clientes HTTP (datosAbiertosApi, geoApi) y qrService
│   ├── store/                 # useStore.js + 8 slices de dominio (src/store/slices/)
│   └── utils/                 # Formateadores (COP, fechas locales, escape CSV)
├── vercel.json                # Rewrites para SPA en Vercel
└── vite.config.js             # Configuración de Vite (manualChunks) y Vitest
```

---

## Autor y Licencia

Proyecto personal desarrollado por **Juan Sebastián Sandoval** ([@Sebas0317](https://github.com/Sebas0317)) — Bogotá, Colombia.

Distribuido bajo licencia [MIT](LICENSE).
