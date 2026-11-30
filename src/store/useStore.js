import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { sanitizeUser } from './helpers'
import { createAuthSlice } from './slices/authSlice'
import { createAuditSlice } from './slices/auditSlice'
import { createNotificationSlice } from './slices/notificationSlice'
import { createInventorySlice } from './slices/inventorySlice'
import { createReservationSlice } from './slices/reservationSlice'
import { createAuthorizationSlice } from './slices/authorizationSlice'
import { createDeliverySlice } from './slices/deliverySlice'
import { createUiSlice } from './slices/uiSlice'

const useStore = create(
  persist(
    (set, get) => ({
      ...createAuditSlice(set, get),
      ...createNotificationSlice(set, get),
      ...createAuthSlice(set, get),
      ...createInventorySlice(set, get),
      ...createReservationSlice(set, get),
      ...createAuthorizationSlice(set, get),
      ...createDeliverySlice(set, get),
      ...createUiSlice(set, get),
    }),
    {
      name: 'snsdm-storage',
      partialize: (state) => ({
        usuarioActual: sanitizeUser(state.usuarioActual),
        auditoria: state.auditoria,
        darkMode: state.darkMode,
        fontScale: state.fontScale,
        highContrast: state.highContrast,
        notificaciones: state.notificaciones,
        mensajesChat: state.mensajesChat,
        favoritos: state.favoritos,
        listaEspera: state.listaEspera,
        ultimoAcceso: state.ultimoAcceso,
        accentColor: state.accentColor,
        notificacionesProgramadas: state.notificacionesProgramadas,
      }),
    }
  )
)

export default useStore
