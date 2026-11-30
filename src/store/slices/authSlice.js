import mockUsuarios from '../../data/mockUsuarios'
import { passwordChangeSchema } from '../../schemas/domainSchemas'
import { sanitizeUser, maskEmail, maskPhone } from '../helpers'

export const createAuthSlice = (set, get) => ({
  usuarioActual: null,
  usuarios: mockUsuarios.map((u) => ({ ...u })),
  ultimoAcceso: null,
  codigosOTP: {},

  login: (emailOrDoc, password, expectedRole = null) => {
    const { usuarios } = get()
    const usuario = usuarios.find(
      (u) =>
        (u.email === emailOrDoc || u.documento === emailOrDoc) &&
        u.password === password &&
        u.activo === true
    )
    if (!usuario) {
      return { ok: false, error: 'Credenciales inválidas' }
    }
    if (expectedRole && usuario.rol !== expectedRole) {
      return { ok: false, error: `No tienes permisos para ingresar al portal de ${expectedRole}` }
    }
    const safeUsuario = sanitizeUser(usuario)
    set({ usuarioActual: safeUsuario, ultimoAcceso: new Date().toISOString() })
    get().registrarEvento(
      'INICIO_SESION',
      `Usuario ${usuario.nombre} (${usuario.rol}) inició sesión`,
      usuario.id
    )
    return { ok: true, usuario: safeUsuario }
  },

  logout: () => {
    set({ usuarioActual: null })
  },

  setUltimoAcceso: () => {
    set({ ultimoAcceso: new Date().toISOString() })
  },

  devSetUser: (userId) => {
    const state = get()
    const usuario = state.usuarios.find((u) => u.id === userId)
    if (usuario) set({ usuarioActual: sanitizeUser(usuario) })
  },

  actualizarPerfil: (datos) => {
    const state = get()
    const usuario = state.usuarioActual
    if (!usuario) return

    const { password: _ignored, rol: _ignoredRol, id: _ignoredId, ...datosPermitidos } = datos || {}
    const usuarioActualizado = { ...usuario, ...datosPermitidos }

    set({
      usuarioActual: sanitizeUser(usuarioActualizado),
      usuarios: state.usuarios.map((u) =>
        u.id === usuario.id ? { ...u, ...datosPermitidos } : u
      ),
    })

    get().agregarNotificacion('Perfil actualizado exitosamente', 'success')
    get().registrarEvento('ACTUALIZAR_PERFIL', `Usuario ${usuario.nombre} actualizó su perfil`, usuario.id)
  },

  cambiarContrasena: (usuarioId, contrasenaActual, nuevaContrasena) => {
    const parsed = passwordChangeSchema.safeParse({ contrasenaActual, nuevaContrasena })
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || 'Contraseña inválida' }
    }
    const state = get()
    const usuario = state.usuarios.find((u) => u.id === usuarioId)
    if (!usuario) return { success: false, error: 'Usuario no encontrado' }
    if (usuario.password !== contrasenaActual) {
      return { success: false, error: 'Contraseña actual incorrecta' }
    }
    const usuarios = state.usuarios.map((u) =>
      u.id === usuarioId ? { ...u, password: nuevaContrasena } : u
    )
    set({ usuarios })
    get().registrarEvento('CAMBIAR_CONTRASENA', `Usuario ${usuario.nombre} actualizó su contraseña`, usuario.id)
    return { success: true }
  },

  generarOTP: (documento) => {
    const state = get()
    const usuario = state.usuarios.find(
      (u) => u.documento === documento && u.rol === 'paciente' && u.activo
    )
    if (!usuario) return { ok: false, error: 'Paciente no encontrado' }
    const otp = '1234'
    set({
      codigosOTP: {
        ...state.codigosOTP,
        [documento]: { codigo: otp, expira: Date.now() + 300000 },
      },
    })
    return {
      ok: true,
      mensaje: `Código enviado a ${maskEmail(usuario.email)} y al teléfono ${maskPhone(usuario.telefono)}`,
      contactoEnmascarado: {
        correo: maskEmail(usuario.email),
        sms: maskPhone(usuario.telefono),
        whatsapp: maskPhone(usuario.telefono),
      },
    }
  },

  loginConOTP: (documento, codigo) => {
    const state = get()
    const otpData = state.codigosOTP[documento]
    if (!otpData) return { ok: false, error: 'Solicita un código primero' }
    if (Date.now() > otpData.expira) return { ok: false, error: 'Código expirado, solicita uno nuevo' }
    if (otpData.codigo !== codigo) return { ok: false, error: 'Código incorrecto' }
    const usuario = state.usuarios.find(
      (u) => u.documento === documento && u.rol === 'paciente' && u.activo
    )
    if (!usuario) return { ok: false, error: 'Paciente no encontrado' }

    const { [documento]: _consumed, ...remainingOTPs } = state.codigosOTP
    const safeUsuario = sanitizeUser(usuario)
    set({
      usuarioActual: safeUsuario,
      ultimoAcceso: new Date().toISOString(),
      codigosOTP: remainingOTPs,
    })
    get().registrarEvento(
      'INICIO_SESION_OTP',
      `Usuario ${usuario.nombre} (${usuario.rol}) inició sesión con código`,
      usuario.id
    )
    return { ok: true, usuario: safeUsuario }
  },
})
