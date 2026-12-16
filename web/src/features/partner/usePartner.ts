import { useExecutive } from '@/features/executive/context'
import type { PartnerModel } from './model'

/** The shared page state, with the model PartnerLayout built. */
export function usePartner() {
  const { model, ...rest } = useExecutive()
  return { ...rest, model: model as PartnerModel }
}
