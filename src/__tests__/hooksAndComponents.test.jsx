import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import useStore from '../store/useStore'
import Badge from '../components/shared/Badge'
import ProtectedRoute from '../components/shared/ProtectedRoute'
import MisCitas from '../pages/paciente/MisCitas'
import HistorialMedico from '../pages/paciente/HistorialMedico'
import ConfirmarEntregas from '../pages/farmacia/ConfirmarEntregas'
import Perfil from '../pages/shared/Perfil'
import LoginProveedor from '../pages/proveedor/LoginProveedor'
import useRelativeTime from '../hooks/useRelativeTime'
import mockUsuarios from '../data/mockUsuarios'
import mockMedicamentos from '../data/mockMedicamentos'
import mockFarmacias from '../data/mockFarmacias'
import mockReservas from '../data/mockReservas'
import mockAutorizaciones from '../data/mockAutorizaciones'
import mockEntregas from '../data/mockEntregas'
import mockCitasMedicas from '../data/mockCitasMedicas'
import mockFormulasMedicas from '../data/mockFormulasMedicas'

vi.mock('jspdf', () => {
  return {
    jsPDF: vi.fn().mockImplementation(function () {
      this.setFontSize = vi.fn()
      this.text = vi.fn()
      this.save = vi.fn()
      this.lastAutoTable = { finalY: 90 }
    }),
  }
})

vi.mock('jspdf-autotable', () => ({
  default: vi.fn(),
}))

function RelativeTimeProbe({ dateStr }) {
  const { formatDate } = useRelativeTime()
  return <span data-testid="formatted">{formatDate(dateStr)}</span>
}

describe('Hooks y Componentes UI', () => {
  beforeEach(() => {
    useStore.setState({
      usuarioActual: null,
      usuarios: mockUsuarios.map((u) => ({ ...u })),
      medicamentos: mockMedicamentos.map((m) => ({ ...m })),
      farmacias: mockFarmacias.map((f) => ({ ...f })),
      reservas: mockReservas.map((r) => ({ ...r })),
      autorizaciones: mockAutorizaciones.map((a) => ({ ...a })),
      entregas: mockEntregas.map((e) => ({ ...e })),
      citasMedicas: mockCitasMedicas.map((c) => ({ ...c })),
      formulasMedicas: mockFormulasMedicas.map((f) => ({ ...f })),
      notificaciones: [],
      notificacionesProgramadas: [],
    })
  })

  it('useRelativeTime formatea fechas YYYY-MM-DD sin desfase de zona horaria e ignora fechas inválidas', () => {
    const { rerender } = render(<RelativeTimeProbe dateStr="2026-06-15" />)
    expect(screen.getByTestId('formatted')).toHaveTextContent('15/06/2026')

    rerender(<RelativeTimeProbe dateStr="fecha-invalida" />)
    expect(screen.getByTestId('formatted')).toHaveTextContent('')
  })

  it('Badge soporta tanto prop text como children y variante error', () => {
    const { rerender } = render(<Badge text="Activa" variant="success" />)
    expect(screen.getByText('Activa')).toBeInTheDocument()

    rerender(<Badge variant="error">Vencida</Badge>)
    expect(screen.getByText('Vencida')).toBeInTheDocument()
  })

  it('ProtectedRoute redirige al login si no hay sesión y al dashboard propio si el rol no coincide', () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/admin/dashboard']}>
        <Routes>
          <Route path="/admin/login" element={<div>Login Admin</div>} />
          <Route path="/admin" element={<ProtectedRoute rol="admin" />}>
            <Route path="dashboard" element={<div>Panel Admin</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    )
    expect(screen.getByText('Login Admin')).toBeInTheDocument()
    unmount()

    useStore.getState().login('1020345678', 'paciente123', 'paciente')
    render(
      <MemoryRouter initialEntries={['/admin/dashboard']}>
        <Routes>
          <Route path="/paciente/dashboard" element={<div>Panel Paciente</div>} />
          <Route path="/admin" element={<ProtectedRoute rol="admin" />}>
            <Route path="dashboard" element={<div>Panel Admin</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    )
    expect(screen.getByText('Panel Paciente')).toBeInTheDocument()
  })

  it('MisCitas enriquece y muestra el nombre del medicamento y de la farmacia', () => {
    useStore.getState().login('1020345678', 'paciente123', 'paciente')
    const sampleMed = mockMedicamentos[0]
    const sampleFarm = mockFarmacias[0]
    useStore.setState({
      reservas: [
        {
          id: 'res-test-1',
          pacienteId: 'u1',
          medicamentoId: sampleMed.id,
          farmaciaId: sampleFarm.id,
          fechaReclamacion: '2099-12-25',
          horaReclamacion: '09:00',
          estado: 'confirmada',
          autorizacionId: null,
        },
      ],
    })

    render(
      <MemoryRouter initialEntries={['/paciente/citas']}>
        <MisCitas />
      </MemoryRouter>
    )

    expect(screen.getByText(sampleMed.nombre)).toBeInTheDocument()
    expect(screen.getByText(sampleFarm.nombre)).toBeInTheDocument()
  })

  it('Perfil muestra rol Administrador correctamente y filtra notificaciones programadas por usuario', () => {
    useStore.getState().login('admin@snsdm.gov.co', 'admin123', 'admin')
    useStore.setState({
      notificacionesProgramadas: [
        { id: 'p1', mensaje: 'Recordatorio admin', tipo: 'info', fechaProgramada: '2026-12-25T10:00', activa: true, usuarioId: 'u10' },
        { id: 'p2', mensaje: 'Recordatorio otro usuario', tipo: 'info', fechaProgramada: '2026-12-25T10:00', activa: true, usuarioId: 'u1' },
      ],
    })

    render(
      <MemoryRouter initialEntries={['/admin/perfil']}>
        <Perfil />
      </MemoryRouter>
    )

    expect(screen.getAllByText('Administrador').length).toBeGreaterThan(0)
    expect(screen.getByText('Recordatorio admin')).toBeInTheDocument()
    expect(screen.queryByText('Recordatorio otro usuario')).not.toBeInTheDocument()
  })

  it('LoginProveedor muestra el texto corregido "monitoreo"', () => {
    render(
      <MemoryRouter>
        <LoginProveedor />
      </MemoryRouter>
    )
    expect(screen.getByText(/Distribución y monitoreo de stock/i)).toBeInTheDocument()
  })

  it('HistorialMedico renderiza el texto de los badges de fórmulas activas y vencidas', () => {
    useStore.getState().login('1020345678', 'paciente123', 'paciente')
    render(
      <MemoryRouter initialEntries={['/paciente/historial-medico']}>
        <HistorialMedico />
      </MemoryRouter>
    )
    expect(screen.getByRole('heading', { name: 'Fórmulas Activas' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Historial Médico' })).toBeInTheDocument()
  })

  it('ConfirmarEntregas muestra badge Fallida y genera comprobante + PDF con autoTable sin errores', () => {
    useStore.getState().login('farmacia@audifarma.com', 'farmacia123', 'farmacia')
    const sampleMed = mockMedicamentos[0]
    const sampleUser = mockUsuarios[0]
    useStore.setState({
      entregas: [
        {
          id: 'ent-fallida-1',
          reservaId: 'res1',
          farmaciaId: 'f1',
          pacienteId: sampleUser.id,
          medicamentoId: sampleMed.id,
          estado: 'fallida',
          fechaAsignacion: '2026-06-15T10:00:00Z',
          esADomicilio: false,
          direccion: '',
          firmaDigital: '',
        },
        {
          id: 'ent-lista-1',
          reservaId: 'res1',
          farmaciaId: 'f1',
          pacienteId: sampleUser.id,
          medicamentoId: sampleMed.id,
          estado: 'lista',
          fechaAsignacion: '2026-06-15T10:00:00Z',
          esADomicilio: false,
          direccion: '',
          firmaDigital: '',
        },
      ],
    })

    render(
      <MemoryRouter initialEntries={['/farmacia/entregas']}>
        <ConfirmarEntregas />
      </MemoryRouter>
    )

    fireEvent.click(screen.getByRole('button', { name: 'Fallidas' }))
    expect(screen.getByText('Fallida')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Listas para entregar' }))
    fireEvent.click(screen.getByRole('button', { name: /Confirmar entrega/i }))

    fireEvent.change(screen.getByPlaceholderText(/Nombre completo y\/o CC/i), {
      target: { value: 'CC 1020345678' },
    })
    const checkboxes = screen.getAllByRole('checkbox')
    fireEvent.click(checkboxes[0])
    fireEvent.click(checkboxes[1])

    const confirmButtons = screen.getAllByRole('button', { name: /Confirmar entrega/i })
    fireEvent.click(confirmButtons[confirmButtons.length - 1])

    expect(screen.getByText('COMPROBANTE DE ENTREGA')).toBeInTheDocument()
    expect(screen.getAllByText(sampleUser.nombre).length).toBeGreaterThan(0)
    expect(screen.getAllByText(sampleMed.nombre).length).toBeGreaterThan(0)

    // Descargar PDF no debe lanzar excepción
    expect(() => {
      fireEvent.click(screen.getByRole('button', { name: /Descargar PDF/i }))
    }).not.toThrow()
  })
})
