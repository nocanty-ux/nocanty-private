import { Hammer } from 'lucide-react'
import { PageHeader } from '@/components/shared'

/** Sezione del pannello nuovo non ancora pronta: si riempie nelle prossime tappe. */
export default function InCostruzione({ titolo, testo }) { // eslint-disable-line react/prop-types
  return (
    <div>
      <PageHeader title={titolo} />
      <div className="card p-10 text-center">
        <Hammer className="w-10 h-10 mx-auto text-gray-300" />
        <p className="mt-3 font-semibold text-gray-900">In costruzione</p>
        <p className="text-sm text-gray-500 mt-1">{testo || 'Questa sezione arriva nelle prossime tappe del pannello nuovo.'}</p>
      </div>
    </div>
  )
}
