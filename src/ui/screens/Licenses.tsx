import { useEffect, useState } from 'react'
import { TopBar } from '../m3/components'
import { useApp } from '../AppContext'
import manifest from '../../assets/data-manifest.json'
import { t } from '../../i18n'

const SQLCIPHER = `Copyright (c) 2008-2026, ZETETIC, LLC
All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:
* Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.
* Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.
* Neither the name of the ZETETIC LLC nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY ZETETIC LLC ''AS IS'' AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL ZETETIC LLC BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.`

/** FR-DICT-05: code AND data licenses, versions, modifications, attributions. */
export function LicensesScreen() {
  const { back } = useApp()
  const [arphic, setArphic] = useState<string | null>(null)
  useEffect(() => { void fetch('/strokes/ARPHICPL.TXT').then((r) => r.text()).then(setArphic) }, [])
  const d = manifest.dictionaries
  return (
    <>
    <TopBar title={t('settings.licenses')} onBack={back} />
    <main className="page no-nav screen-enter stack">
      <div className="card">
        <h3 className="title-m emph" style={{ margin: '0 0 8px' }}>{t('lic.cfdictTitle')}</h3>
        <p className="body-m">{t('lic.cfdictBody')}</p>
        <p className="body-s on-variant">{t('lic.snapshot', { release: d.cfdict.source_release, n: d.cfdict.entries, sha: d.cfdict.sha256.slice(0, 16) })}{t('lic.unmaintained')}</p>
        <p className="body-s on-variant">{t('lic.dictModification')}</p>
      </div>
      <div className="card">
        <h3 className="title-m emph" style={{ margin: '0 0 8px' }}>{t('lic.cedictTitle')}</h3>
        <p className="body-m">{t('lic.cedictBody')}</p>
        <p className="body-s on-variant">{t('lic.snapshot', { release: d.cedict.source_release, n: d.cedict.entries, sha: d.cedict.sha256.slice(0, 16) })}</p>
        <p className="body-s on-variant">{t('lic.dictModification')}</p>
      </div>
      <div className="card">
        <h3 className="title-m emph" style={{ margin: '0 0 8px' }}>{t('lic.strokesTitle')}</h3>
        <p className="body-m">{t('lic.strokesBody', { version: manifest.strokes.version, n: manifest.strokes.characters })}</p>
        <details><summary>{t('lic.arphicText')}</summary><pre className="lic">{arphic ?? t('lic.loading')}</pre></details>
      </div>
      <div className="card">
        <h3 className="title-m emph" style={{ margin: '0 0 8px' }}>{t('lic.fontsTitle')}</h3>
        <p className="body-m">{t('lic.fontsBody')}</p>
      </div>
      <div className="card">
        <h3 className="title-m emph" style={{ margin: '0 0 8px' }}>{t('lic.sqlcipherTitle')}</h3>
        <p className="body-m">{t('lic.sqlcipherBody')}</p>
        <pre className="lic">{SQLCIPHER}</pre>
      </div>
      <div className="card">
        <h3 className="title-m emph" style={{ margin: '0 0 8px' }}>{t('lic.codeTitle')}</h3>
        <p className="body-m">{t('lic.codeBody')}</p>
        <ul className="body-m">{manifest.npm.map((p) => <li key={p.name + p.version}>{p.name} {p.version} — {p.license}</li>)}</ul>
        <p className="body-s on-variant">{t('lic.codeNote')}</p>
      </div>
      <p className="body-s on-variant">{t('lic.exportsNote')}</p>
    </main>
    </>
  )
}
