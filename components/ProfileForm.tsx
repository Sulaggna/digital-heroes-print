'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';

export function ProfileForm({ initial }: { initial: { id: string; email: string; full_name: string; company: string; phone: string } }) {
  const router = useRouter();
  const [form, setForm] = useState(initial);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | string>('idle');
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setState('saving');
    const { error } = await supabaseBrowser().from('profiles').update({ full_name: form.full_name.trim(), company: form.company.trim() || null, phone: form.phone.trim() || null }).eq('id', initial.id);
    setState(error ? error.message : 'saved');
    router.refresh();
  }
  const field = (k: 'full_name' | 'company' | 'phone', label: string, type = 'text') => (
    <label className="block"><span className="label">{label}</span><input className="field" type={type} value={form[k]} onChange={(e) => { setForm({ ...form, [k]: e.target.value }); setState('idle'); }} /></label>
  );
  return (
    <form onSubmit={save} className="panel mt-6 space-y-4 p-5">
      <label className="block"><span className="label">Email</span><input className="field bg-plate-light" value={form.email} disabled /></label>
      {field('full_name', 'Name')}
      {field('company', 'Company or club')}
      {field('phone', 'Phone', 'tel')}
      <div className="flex items-center gap-3">
        <button className="btn-primary" disabled={state === 'saving'}>{state === 'saving' ? 'Saving…' : 'Save profile'}</button>
        {state === 'saved' && <span className="text-sm text-ok" role="status">Profile saved</span>}
        {!['idle', 'saving', 'saved'].includes(state) && <span className="text-sm text-bad" role="alert">{state}</span>}
      </div>
    </form>
  );
}
