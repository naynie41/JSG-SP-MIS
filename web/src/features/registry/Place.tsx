import { Muted, TwoLine } from '@/components/Console'
import { titleCase } from './constants'

/** An LGA with its ward under it. */
export const Place = ({ lga, ward }: { lga: string | null; ward: string | null }) =>
  lga ? <TwoLine main={titleCase(lga)} sub={ward} /> : <Muted>Not set</Muted>
