import { useEffect, useState } from 'react'
import { TopBar } from '../m3/components'
import { useApp } from '../AppContext'
import manifest from '../../assets/data-manifest.json'

const SQLCIPHER = `Copyright (c) 2008-2026, ZETETIC, LLC
All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:
* Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.
* Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.
* Neither the name of the ZETETIC LLC nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY ZETETIC LLC ''AS IS'' AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL ZETETIC LLC BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.`

/** FR-DICT-05 : licences de code ET de données, versions, modifications, attributions. */
export function LicensesScreen() {
  const { back } = useApp()
  const [arphic, setArphic] = useState<string | null>(null)
  useEffect(() => { void fetch('/strokes/ARPHICPL.TXT').then((r) => r.text()).then(setArphic) }, [])
  const d = manifest.dictionaries
  return (
    <>
    <TopBar title="Sources et licences" onBack={back} />
    <main className="page no-nav screen-enter stack">
      <div className="card">
        <h3 className="title-m emph" style={{ margin: '0 0 8px' }}>Dictionnaire français — CFDICT</h3>
        <p className="body-m">© Chine Informations — <b>https://chine.in</b> (David Houstin et contributeurs). Licence <b>CC BY-SA 3.0</b> (https://creativecommons.org/licenses/by-sa/3.0/).</p>
        <p className="body-s on-variant">Snapshot {d.cfdict.source_release} · {d.cfdict.entries} entrées · sha256 {d.cfdict.sha256.slice(0, 16)}… · l’éditeur indique que ce fichier n’est plus tenu à jour.</p>
        <p className="body-s on-variant">Modification : {d.cfdict.modification} Les fragments dérivés sont redistribués sous la même licence.</p>
      </div>
      <div className="card">
        <h3 className="title-m emph" style={{ margin: '0 0 8px' }}>Dictionnaire anglais — CC-CEDICT</h3>
        <p className="body-m">CC-CEDICT, publié par MDBG (https://www.mdbg.net) ; CEDICT © 1997, 1998 Paul Andrew Denisowski. Licence <b>CC BY-SA 4.0</b> (https://creativecommons.org/licenses/by-sa/4.0/).</p>
        <p className="body-s on-variant">Snapshot {d.cedict.source_release} · {d.cedict.entries} entrées · sha256 {d.cedict.sha256.slice(0, 16)}…</p>
        <p className="body-s on-variant">Modification : {d.cedict.modification} Les fragments dérivés sont redistribués sous la même licence.</p>
      </div>
      <div className="card">
        <h3 className="title-m emph" style={{ margin: '0 0 8px' }}>Données de traits — Hanzi Writer Data / Make Me a Hanzi</h3>
        <p className="body-m">hanzi-writer-data {manifest.strokes.version} ({manifest.strokes.characters} caractères), dérivées des polices Arphic via Make Me a Hanzi (graphics.txt). Licence <b>Arphic Public License</b>. {manifest.strokes.modification}</p>
        <details><summary>Texte de l’Arphic Public License</summary><pre className="lic">{arphic ?? 'chargement…'}</pre></details>
      </div>
      <div className="card">
        <h3 className="title-m emph" style={{ margin: '0 0 8px' }}>SQLCipher (base locale, non chiffrée)</h3>
        <p className="body-m">Utilisé par le plugin SQLite même sans chiffrement. Licence de type BSD (Zetetic Community Edition).</p>
        <pre className="lic">{SQLCIPHER}</pre>
      </div>
      <div className="card">
        <h3 className="title-m emph" style={{ margin: '0 0 8px' }}>Code</h3>
        <p className="body-m">HanziNote est un projet personnel. Bibliothèques embarquées :</p>
        <ul className="body-m">{manifest.npm.map((p) => <li key={p.name + p.version}>{p.name} {p.version} — {p.license}</li>)}</ul>
        <p className="body-s on-variant">jszip est distribué sous double licence ; l’option MIT est retenue. ts-fsrs inclut @open-spaced-repetition/srs-kit (BSD-3-Clause).</p>
      </div>
      <p className="body-s on-variant">Vos exports personnels contiennent la source et la valeur sélectionnée de chaque entrée, pas les dictionnaires.</p>
    </main>
    </>
  )
}
