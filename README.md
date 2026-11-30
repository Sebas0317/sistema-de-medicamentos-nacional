# SNSDM — Sistema Nacional de Seguimiento y Disponibilidad de Medicamentos

Prototipo web desarrollado para **Ingeniería de Software (IV Semestre)** en la **Universidad del Tolima – CAT Kennedy** (Bogotá, 2026).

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

Cuando un paciente en Colombia sale de consulta con una fórmula médica, suele encontrarse con el mismo problema: no sabe en qué farmacia hay existencias reales, tiene que desplazarse entre varias sedes o esperar autorizaciones manuales de la EPS sin trazabilidad clara. Por otro lado, farmacias y proveedores trabajan con inventarios aislados y sin alertas tempranas de desabastecimiento.

**SNSDM** modela en una sola interfaz web el flujo completo entre **pacientes, EPS, farmacias, proveedores y administradores**: consulta de disponibilidad, reserva con cita, validación de autorizaciones, control de stock, confirmación de entregas y auditoría de eventos.

**Qué incluye y qué queda fuera de este prototipo:**
- Incluye el flujo completo en frontend con datos simulados realistas (15 medicamentos con código ATC, 5 farmacias en Bogotá, 5 EPS, 5 centros de salud, 23 usuarios, fórmulas médicas y citas), persistencia local con Zustand, mapas con Leaflet, gráficas con Recharts y exportación de reportes en PDF/CSV.
- No se integra con APIs reales de EPS, hospitales ni entidades gubernamentales (alcance definido como prototipo académico funcional, siguiendo el acta del proyecto y los principios de protección de datos de la Ley 1581 de 2012).

---

## Portales por rol

| Rol | Qué puede hacer en el prototipo |
| --- | --- |
| **Paciente** | Iniciar sesión con contraseña o código OTP (`1234` por correo, SMS o WhatsApp), consultar disponibilidad por farmacia, reservar medicamentos (retiro en sede o domicilio), reprogramar o cancelar reservas, ver citas en calendario, revisar fórmulas activas/vencidas, pedir extensión de fórmula a la EPS, ubicar farmacias y centros en mapa y descargar su historial clínico en JSON. |
| **EPS** | Revisar indicadores de solicitudes, aprobar o rechazar autorizaciones de medicamentos con motivo obligatorio y extender fórmulas médicas vencidas por 90 días. |
| **Farmacia** | Gestionar el inventario con semáforo de stock, registrar entradas/salidas con historial de movimientos, marcar entregas como listas, confirmar dispensación con firma digital y comprobante PDF o registrar fallos de entrega. |
| **Proveedor** | Monitorear alertas de stock crítico en todas las farmacias, registrar nuevos lotes con fecha de vencimiento (sumando automáticamente al inventario) y comunicarse por chat con farmacias. |
| **Administrador** | Consultar métricas globales del sistema, generar y exportar reportes en PDF, CSV (Excel) o imagen PNG con filtro por fechas, y auditar cada evento registrado con filtros y descarga CSV. |

Funciones transversales disponibles en todos los portales: modo oscuro persistente, selector de color de acento, panel de notificaciones en tiempo real, programación de recordatorios y edición de perfil / cambio de contraseña.

---

## Arquitectura y diseño (UML)

El diseño del sistema se estructuró bajo metodología **Scrum** (15 historias de usuario, 10 casos de uso y 14 requisitos funcionales) y principios **SOLID**, separando responsabilidades en 10 paquetes de dominio para mantener bajo acoplamiento:

- **Núcleo de operación:** `reservation` y `delivery` orquestan el flujo principal.
- **Base transversal:** `auth` (identidad y OTP, sin dependencias hacia el negocio) y `audit` (sumidero centralizado de trazabilidad).
- **Módulos de soporte:** `inventory`, `authorization`, `geolocation`, `notification`, `configuration` y `reporting` (consume solo desde `audit`).

![Diagrama de paquetes SNSDM](docs/diagrams/paquetes.png)

<details>
<summary>Ver Diagrama de Clases</summary>

![Diagrama de clases SNSDM](docs/diagrams/clases.png)

</details>

<details>
<summary>Ver Diagrama de Secuencia (búsqueda, autorización EPS y entrega)</summary>

![Diagrama de secuencia SNSDM](docs/diagrams/secuencia.png)

</details>

<details>
<summary>Ver Mapa de Historias de Usuario por actor</summary>

![Mapa de historias de usuario SNSDM](docs/diagrams/historias-usuario.png)

</details>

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
| `npm run build` | Genera el bundle de producción en `dist/` |
| `npm run preview` | Sirve localmente el build de producción |
| `npm test` | Ejecuta la suite de pruebas unitarias y de componentes con Vitest |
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
├── docs/diagrams/          # Diagramas UML del proyecto (paquetes, clases, secuencia e historias)
├── src/
│   ├── __tests__/          # Pruebas unitarias de reglas de negocio e integración de vistas (Vitest)
│   ├── components/         # Componentes compartidos y específicos por rol (Navbar, Modal, Chat, etc.)
│   ├── data/               # 12 archivos de datos mock con integridad referencial validada
│   ├── hooks/              # useInventarioAlerts y useRelativeTime
│   ├── pages/              # Vistas organizadas por portal: paciente, eps, farmacia, proveedor, admin y shared
│   ├── routes/             # AppRouter.jsx con rutas protegidas por rol
│   └── store/              # useStore.js (estado global con Zustand y persistencia selectiva)
├── vercel.json             # Rewrites para SPA en Vercel
└── vite.config.js          # Configuración de Vite y Vitest
```

---

## Stack principal

- **Frontend:** React 18, React Router 6, Tailwind CSS 3, Lucide React
- **Estado:** Zustand 5 (persistencia selectiva en `localStorage` sin almacenar contraseñas)
- **Visualización y mapas:** Recharts, Leaflet + React Leaflet
- **Exportación:** jsPDF + `jspdf-autotable` (PDF), `html2canvas` (PNG), exportación CSV con escape seguro
- **Pruebas:** Vitest, Testing Library (`@testing-library/react`, `@testing-library/jest-dom`), jsdom

---

## Equipo (CIPA)

Proyecto académico desarrollado en la **Universidad del Tolima – Facultad de Ingeniería de Sistemas (IDEAD, CAT Kennedy)** bajo la dirección de la docente **Edna Lucero Triana Salgado**.

- **Juan Sebastian Sandoval** — [@Sebas0317](https://github.com/Sebas0317)
- **Andres Cipamocha**
- **Cebastian Molina**
- **Diego Lavacude**

Distribuido bajo licencia [MIT](LICENSE).
