// Sección de Ayuda: donar, créditos (CatBox Tool + OpenBox3D) y atajos de teclado.
import React from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { IconHelpCircle, IconX, IconHeart, IconBrandGithub, IconExternalLink, IconKeyboard } from '@tabler/icons-react';
import { useT } from '../i18n/index.js';
import { C } from './widgets.jsx';
import { CATBOX_REPO, OPENBOX_REPO, DONATE_URL, CATBOX_NAME, OPENBOX_NAME, CATBOX_AUTHOR, OPENBOX_AUTHOR, OPENBOX_LICENSE } from '../links.js';
import { openExternal } from '../platform.js';

const SHORTCUTS = [
  ['Ctrl / ⌘ + C', 'Copiar selección'],
  ['Ctrl / ⌘ + V', 'Pegar'],
  ['Ctrl / ⌘ + X', 'Cortar'],
  ['Ctrl / ⌘ + D', 'Duplicar'],
  ['Ctrl / ⌘ + Z', 'Deshacer'],
  ['Ctrl / ⌘ + ⇧ + Z', 'Rehacer'],
  ['Supr / Borrar', 'Eliminar'],
  ['Ctrl / ⌘ + A', 'Seleccionar todo'],
  ['Ctrl / ⌘ + 0', 'Zoom 100%'],
  ['Ctrl / ⌘ + + / −', 'Acercar / alejar'],
  ['Espacio + arrastrar', 'Desplazarse por el lienzo'],
  ['Rueda o pellizco (trackpad)', 'Zoom hacia el cursor']
];

const btn = { padding: '8px 14px', borderRadius: 6, border: '1px solid #d8d0c2', background: '#fff', cursor: 'pointer', fontSize: 12.5, color: '#3d3830', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 6 };

export function HelpDialog({ open, onClose }) {
  const t = useT();
  return (
    <Dialog.Root open={!!open} onOpenChange={o => { if (!o && onClose) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay style={{ position: 'fixed', inset: 0, background: 'rgba(33,29,24,0.45)', zIndex: 1000 }} />
        <Dialog.Content aria-describedby={undefined} style={{ position: 'fixed', left: '50%', top: '50%', transform: 'translate(-50%,-50%)', width: 'min(560px, calc(100vw - 32px))', maxHeight: 'calc(100vh - 48px)', display: 'flex', flexDirection: 'column', background: '#fdfcf7', borderRadius: 12, border: '1px solid #ded5c4', boxShadow: '0 24px 60px rgba(33,29,24,0.28)', zIndex: 1001, fontFamily: 'inherit' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '16px 20px 10px' }}>
            <IconHelpCircle size={22} stroke={1.8} color={C.brand} />
            <Dialog.Title style={{ margin: 0, fontSize: 16, color: C.ink, flex: 1 }}>{t('Ayuda')}</Dialog.Title>
            <Dialog.Close asChild><button aria-label={t('Cerrar')} style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: C.dim, display: 'flex' }}><IconX size={18} /></button></Dialog.Close>
          </div>

          <div style={{ overflowY: 'auto', padding: '4px 20px 8px' }}>
            {/* Donar */}
            <div style={{ padding: '12px 0', borderTop: '1px solid #e7e0d4' }}>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: C.ink, display: 'flex', alignItems: 'center', gap: 7 }}>
                <IconHeart size={16} color="#d23a5e" style={{ flex: 'none' }} />{t('Apoya el desarrollo')}
              </div>
              <p style={{ fontSize: 12.5, color: C.dim, lineHeight: 1.55, margin: '6px 0 10px' }}>
                {t('CatBox Tool es gratuito y de código abierto. Si te resulta útil, una donación ayuda a mantenerlo y mejorarlo.')}
              </p>
              <button onClick={() => openExternal(DONATE_URL)} style={{ ...btn, border: 'none', background: '#ffc439', color: '#111', fontWeight: 700, padding: '10px 18px', fontSize: 13.5 }}>
                <IconHeart size={16} fill="#111" />{t('Donar con PayPal')}
              </button>
            </div>

            {/* Créditos */}
            <div style={{ padding: '12px 0', borderTop: '1px solid #e7e0d4' }}>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: C.ink }}>{t('Créditos')}</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10 }}>
                <IconBrandGithub size={18} color={C.ink} style={{ flex: 'none' }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: C.ink }}>{CATBOX_NAME}</div>
                  <div style={{ fontSize: 12, color: C.dim }}>{t('Hecho por {autor}', { autor: CATBOX_AUTHOR })}</div>
                </div>
                <button onClick={() => openExternal(CATBOX_REPO)} style={btn}><IconExternalLink size={14} />{t('Repositorio')}</button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, paddingTop: 8, borderTop: '1px dashed #e7e0d4' }}>
                <IconBrandGithub size={18} color={C.dim} style={{ flex: 'none' }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, color: C.ink }}>{OPENBOX_NAME}</div>
                  <div style={{ fontSize: 12, color: C.dim }}>{t('Proyecto original de {autor} ({licencia}) en el que se basa {nombre}.', { autor: OPENBOX_AUTHOR, licencia: OPENBOX_LICENSE, nombre: CATBOX_NAME })}</div>
                </div>
                <button onClick={() => openExternal(OPENBOX_REPO)} style={btn}><IconExternalLink size={14} />{t('Original')}</button>
              </div>
            </div>

            {/* Atajos */}
            <div style={{ padding: '12px 0', borderTop: '1px solid #e7e0d4' }}>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: C.ink, display: 'flex', alignItems: 'center', gap: 7 }}>
                <IconKeyboard size={16} style={{ flex: 'none' }} />{t('Atajos de teclado')}
              </div>
              <div style={{ marginTop: 8 }}>
                {SHORTCUTS.map(([k, desc]) => (
                  <div key={k} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '4px 0', fontSize: 12 }}>
                    <span style={{ color: '#6d6557' }}>{t(desc)}</span>
                    <code style={{ fontFamily: "'JetBrains Mono',monospace", fontSize: 11, color: C.brand, background: '#f0ebe0', padding: '2px 7px', borderRadius: 4, whiteSpace: 'nowrap' }}>{k}</code>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div style={{ padding: '10px 20px 14px', borderTop: '1px solid #e7e0d4', fontSize: 11.5, color: C.mut }}>
            {CATBOX_NAME} · v0.4.0 · {t('Basado en')} {OPENBOX_NAME} ({OPENBOX_LICENSE})
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
