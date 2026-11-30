import { z } from 'zod'

export const reservaSchema = z.object({
  pacienteId: z.string().min(1, 'Paciente requerido'),
  medicamentoId: z.string().min(1, 'Medicamento requerido'),
  farmaciaId: z.string().min(1, 'Farmacia requerida'),
  fechaReclamacion: z.string().min(8, 'Fecha de reclamación requerida'),
  horaReclamacion: z.string().min(4, 'Hora de reclamación requerida'),
  cantidad: z.coerce.number().int().min(1, 'Cantidad mínima: 1').max(90, 'Máximo 90 unidades').default(1),
  notas: z.string().max(500).optional().default(''),
  esADomicilio: z.boolean().optional().default(false),
  direccion: z.string().max(250).optional().default(''),
}).refine(
  (data) => !data.esADomicilio || data.direccion.trim().length >= 5,
  { message: 'Ingresa una dirección válida para envío a domicilio', path: ['direccion'] }
)

export const suministroSchema = z.object({
  proveedorId: z.string().min(1, 'Proveedor requerido'),
  farmaciaId: z.string().min(1, 'Farmacia requerida'),
  medicamentoId: z.string().min(1, 'Medicamento requerido'),
  cantidad: z.coerce.number().int().min(1, 'Cantidad mínima: 1').max(10000, 'Máximo 10,000 unidades'),
  numeroLote: z.string().trim().min(2, 'Número de lote requerido'),
  fechaVencimiento: z.string().min(8, 'Fecha de vencimiento requerida'),
  condicionesTransporte: z.string().optional().default(''),
  observaciones: z.string().optional().default(''),
})

export const passwordChangeSchema = z.object({
  contrasenaActual: z.string().min(1, 'Contraseña actual requerida'),
  nuevaContrasena: z.string().min(6, 'La nueva contraseña debe tener al menos 6 caracteres'),
})

export const perfilSchema = z.object({
  email: z.string().email('Email inválido').optional(),
  telefono: z.string().min(7, 'Teléfono inválido').max(20).optional(),
})
