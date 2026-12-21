# Re-Union X

*Un restauro amatoriale di Kingdom Hearts Union χ[Cross]* (repository: Re-Union-X)

[English](README.md) | **Italiano**

**Come giocare:** [app Re-Union X](https://re-union-x.github.io/Re-Union-X/#play) (Android, sito in inglese) · **Sito del progetto:** [Re-Union X](https://re-union-x.github.io/Re-Union-X/) · **Cerchiamo aiuto:** [post su Reddit](https://www.reddit.com/r/KingdomHearts/comments/1xcbwjg/) / [Cosa cerchiamo](#cosa-cerchiamo) · **Bug:** [segnala un bug](https://github.com/Re-Union-X/Re-Union-X/issues/new?template=bug_report.yml)

> **Come giocare:** l'**app Re-Union X** è disponibile per tutti dal 20 dicembre 2026: si scarica dalla
> [sezione Play del sito](https://re-union-x.github.io/Re-Union-X/#play). Fa girare il server restaurato sul telefono Android (o su un PC con un emulatore
> Android) e costruisce il gioco dalla **tua copia** del gioco Android originale; gli aggiornamenti arrivano dentro
> l'app. Novità e aiuto sul nostro [Discord](https://discord.gg/reunionx).

> **Avvertenza.** Questo è un progetto amatoriale, non ufficiale e non commerciale. Non è affiliato a Square Enix
> o Disney, né approvato o sponsorizzato da loro. *Kingdom Hearts*, *Kingdom Hearts Union χ[Cross]* e tutti i
> nomi, personaggi e asset collegati appartengono ai rispettivi proprietari. Qui non si distribuiscono file del
> gioco. Vedi [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
>
> **Nome.** «Re-Union X» non ha legami con **KH ReUnion** ([@KH_ReUnion](https://x.com/KH_ReUnion)), un progetto amatoriale
> diverso con un nome simile. Se il suo team ci chiedesse di cambiare nome, ne parleremo volentieri.

> La documentazione di lavoro (HANDOFF, ISSUES, note tecniche, diario) è in inglese dal 22 ottobre 2026;
> questa pagina riassume il progetto in italiano.

Progetto di preservazione: ripristinare **Kingdom Hearts Union χ[Cross] · Dark Road**
come esperienza giocabile in locale, dopo la chiusura dei server (maggio 2021) e la
rimozione dall'app di quasi tutte le funzionalità di Union χ, ridotta a theater mode.

## Come è fatto questo progetto

**Il server è il risultato di lavoro umano.** Ogni decisione su cosa fa, su come si ricostruiscono i contenuti perduti e su cosa
vedono i giocatori la prende il team, spesso dopo **settimane di progettazione**: i cataloghi, i sistemi di progressione e le altre
funzioni che esistono solo su questo server sono nati da quelle discussioni.

Usiamo i modelli di IA (Claude) come strumento. Svolgono quasi tutto il reverse-engineering e la ricostruzione degli asset
perduti, sempre seguendo un progetto approvato dal team. Niente entra senza
controllo: **ogni funzione viene giocata e provata da persone su dispositivi reali**, e ogni asset ricostruito, dalle board e dalle
texture dei nemici alle mappe del 2016–2017 assenti dai file a nostra disposizione, **viene controllato e approvato da una persona
prima di essere pubblicato.** Quando i risultati sono sbagliati, vengono rimandati indietro.

**Se questo progetto è ancora vivo, è grazie alla community e alle persone che ci hanno aperto la strada.** **Chiunque abbia aiutato,
in qualsiasi modo, è elencato nei [ringraziamenti](#ringraziamenti)**, e per noi conta molto. Ognuno di noi ha una vita e un
lavoro: senza questi modelli non saremmo mai arrivati fin qui in così poco tempo, per quanto amiamo il gioco.

## Stato

| Fase | Descrizione | Stato |
|---|---|---|
| 1 | Reperimento client e valutazione fattibilità | ✅ completata |
| 2 | Ricognizione tecnica — architettura, protocollo, schema dati | ✅ completata |
| A | Analisi statica del client: host ed endpoint | ✅ completata |
| B | Server REST minimo → il client raggiunge la home screen | ✅ APK 4.3.1 **originale** su LDPlayer 9 (Android 9): nuovo giocatore, Prologue, home |
| C | Schema dei campi delle 54 tabelle master | ✅ completata — 106 tabelle, 1.739 campi |
| D | Popolamento master data, quest e combattimento single-player | ✅ fatto — Storia, Raid, Eventi, Coliseum (PvE), Coliseum PvP e Union Cross (in solitario) completi; le mappe evento generate sono ancora in revisione — [dettagli sotto](#fase-d-in-dettaglio) |
| E | Photon self-hosted per Union Cross / raid / PvP | ✅ Union Cross giocato da soli nella stanza sul server delle stanze del ReLux Team (dicembre 2026); Re-Union X resta single player: niente gioco con altre persone |

Stato aggiornato al 21 dicembre 2026. Le schermate che il client 4.3.1 non trova più nelle
risorse (layout CocoStudio, testi, animazioni) vengono **ricostruite**: dagli originali
vicini, dai nomi dei widget cercati dal client e da immagini di riferimento dell'epoca.

**[HANDOFF.md](HANDOFF.md)** — come riprendere: stato del banco e prossimo passo.
**[Notices del gioco](https://re-union-x.github.io/Re-Union-X/notices/)** (pagina web nello stile del gioco, in inglese; anche come [docs/NOTICES.md](docs/NOTICES.md)) — come funziona il gioco restaurato e dove differisce dall'originale.
**[docs/ISSUES.md](docs/ISSUES.md)** — i problemi aperti e chiusi; note tecniche per area in
[docs/notes/](docs/notes/), diario completo del lavoro (ogni problema risolto con la sua causa) in
[docs/journal/](docs/journal/).
**[REPORT.md](REPORT.md)** — risultati della ricognizione. **[PHASE-A.md](PHASE-A.md)** — analisi statica.
**[PHASE-C.md](PHASE-C.md)** — i campi delle tabelle master.

### Fase D in dettaglio

- **Storia:** missioni **1–979** con le mappe e le stanze originali (dai dati JP 4.3.1), filmati, musica per missione,
  statistiche e livelli originali dei nemici, obiettivi, forzieri e Trophy.
- **Combattimento e medaglie:** Special Attack con danno variabile e attacchi dei nemici; Medal List, vendita, Level Up (pallini e
  guilt, skill, trait, Trait Medal), Evolve.
- **Shop e progressione:** Moogle Shop; lo Shop con i banner originali (789 deal con garanzie, pity, rotazione settimanale,
  stagionali, banner fissato e catalogo con filtri); Profilo, Missioni e campagne Limited, pet, livelli Lux fino a 999, la scheda
  Special con il suo catalogo.
- **Raid** (in solitaria), completi dal 6 novembre: tutti i **194** raid mondiali 2016–2021 (424 livelli, 501 Raid Board), ogni
  boss restaurato (45 modelli, alcuni ricostruiti e approvati), i banner originali e una pagina Details per raid, raid
  settimanali che seguono la Storia, boss raid nelle missioni 4–825, Raid Coin e un Raid Catalog. Una regola raid non è
  originale (lunedì–venerdì l'AP originale, sabato–domenica 0 AP, Lux x2 e Bonus Time tutto il giorno).
- **Missioni evento**, complete dal 30 novembre: tutte le **5.218** missioni evento di 671 eventi (tutti gli eventi worldwide),
  che seguono la Storia come lo Shop, con un Event Catalog (un evento passato tenuto), mappe, nemici, obiettivi, premi e
  probabilità di drop originali. Comprende le Gem Quest, gli eventi Event Coin, gli eventi sfida e battaglia, gli eventi
  dell'Organizzazione XIII, The Keyblade War, le **High Score Challenge** (67), le Hades e Moon Gem Cup, i Damage Contest e gli
  eventi del 2016 con il 1° anniversario «Colossal Creatures».
- **Board e booster:** 139 Event Board in 32 gruppi (gli Event Coin non scadono mai), le **Avatar Board** a tempo limitato (343
  per Jewel, 118 gratuite) con un Avatar Board Catalog, i **Booster** (428) e i **Bonus Time** originali, i bonus di login
  speciali e i Lux boost.
- **Coliseum** (PvE), dalla missione Story 130: **63 stagioni mensili, aprile 2016 – giugno 2021**, con tier, round, Coliseum
  Coin, Tier Reward, Coliseum Board, premi di classifica come soglie di punteggio e un Coliseum Catalog; un Game Catalog nella
  scheda Events raccoglie tutti i catalog.
- **Coliseum PvP**, completo (1 dicembre 2026): tutte le 158 settimane originali, in single player contro avversari generati, premi a punti e di classifica per vittorie, classifiche, la parata settimanale, missioni PvP e i Ticket Draw (la notice PvP elenca ogni differenza).
- **Union Cross**, completo in single player (dicembre 2026): gli eventi originali 2017–2021 con i loro **1.038** stage, boss, mappe, premi e **1.102** Cross Board, giocati da soli nella stanza sul server delle stanze del ReLux Team (niente party, niente altri giocatori), un Union Cross Catalog con un evento tenuto e le Cross Coin in un unico saldo che non scade mai.
- **Mappe generate in revisione:** **923** missioni evento, le cui mappe originali non sono state conservate, si
  giocano su mappe ricostruite con le stanze del gioco; la community le confronta una per una con i video del gioco
  originale (**490** controllate al 21 dicembre), e ogni revisione viene verificata sul suo video prima di entrare nel gioco.
- **Grafiche dei nemici:** tutte le **245** famiglie di nemici delle missioni 1–979: **209** del tutto originali, **36**
  restaurate con lavoro di ricostruzione.
- I valori persi nei dati originali sono ricostruiti e dichiarati nel gioco: le **Notices** in gioco spiegano ogni differenza
  dall'originale. I contenuti solo giapponesi non sono serviti.

## Cosa cerchiamo

Chiediamo solo **informazioni**, mai file del gioco. Gran parte dei contenuti veniva scaricata dai
server dopo l'installazione e viene ricostruita dal progetto. Dal 27 ottobre non manca piu' nessuna
famiglia di nemici della storia (appello del 22 ottobre su
[Reddit](https://www.reddit.com/r/KingdomHearts/comments/1xcbwjg/)); aiutano ancora screenshot e video
delle **36 famiglie ricostruite** (elencate sul [sito](https://re-union-x.github.io/Re-Union-X/#status)) per
verificarle e migliorarle, degli eventi ricostruiti di novembre 2016 - marzo 2018 e tutto cio' che riguarda **Coliseum, Union Cross e PvP** (screenshot, video, regole,
premi, guide). Contattaci aprendo una issue; non inviare ne' pubblicare file del gioco.

## Sintesi tecnica

- Il gioco è **Cocos2d-x con logica in C++ nativo** (non Unity/IL2CPP).
- La libreria del client non ha quasi nomi di funzione: il livello API si è trovato dalle stringhe
  di protocollo.
- Il client è protetto da un protector di terze parti: gira solo l'APK originale, su Android 9
  ([protector.md](docs/notes/protector.md)).
- Due stack di rete: **REST** (AES-256-CBC + gzip, chiave negoziata col server) e
  **Photon/eNet UDP** per il realtime.
- Le classi delle tabelle master del client espongono lo schema dei dati: **107 tabelle** nella build online
  WW 4.3.1, **54 rimosse** nel passaggio alla 5.0.1 offline. Quelle 54 sono la misura
  esatta del lavoro — e i loro **759 campi** sono stati ricavati dal binario, con nome
  e ordine delle colonne.
- Il **motore di combattimento è ancora intatto** nel client offline: va rialimentato
  con i dati, non riscritto.

## Struttura

```
REPORT.md, PHASE-*.md   Ricognizione e analisi
HANDOFF.md              Come riprendere il lavoro (stato e prossimo passo)
docs/                   ISSUES.md (problemi), notes/ (note tecniche per area), journal/ (diario),
                        NOTICES.md e notices/ (Notices del gioco, pagina web su GitHub Pages)
server/                 Server Node.js: API REST, DNS, tabelle master e di gioco generate
                        (server/README.md)
tools/ldplayer/         Banco su LDPlayer: avvio, sessioni (session/), tombstone
recon/tools/            Strumenti di analisi e di costruzione delle risorse (Python)
recon/out/              Schemi d'interfaccia: campi e tipi delle tabelle master, schemi delle risposte
                        (gli script di ricerca sul client restano privati, fuori dal repository)
recon/dl/ ext/ web/     Materiale proprietario — NON versionato
```

### Ciclo di lavoro sul banco

| Comando | A cosa serve |
|---|---|
| `tools/ldplayer/session/relogin.ps1` | riavvia server e app con il giocatore salvato, fino alla home |
| `tools/ldplayer/session/build-resources.ps1 -Quick` | rigenera layout e testi e li scrive nel guest (~40 s, nessun download) |
| `tools/ldplayer/session/build-resources.ps1 -Version N` + `update-resources.ps1` | nuova versione completa delle risorse, scaricata dal client (~5 min); poi toccare a mano KHUX START (200,1020) e Download (1220,715) |
| `node server/check-stage-data.js` | controllo offline dei dati delle missioni |
| `node server/export-notices.js [--check]` | esporta le Notices del gioco in `docs/NOTICES.md` e `docs/notices/index.html` |

### Strumenti

| Script | Funzione |
|---|---|
| strumenti di ricerca sul client (privati) | hanno prodotto gli schemi d'interfaccia, delle risposte e delle master in `recon/out` |
| `strings.py` | Estrattore di stringhe da binari |
| `demangle.py`, `scope_methods.py` | Strumenti di ricerca sui nomi presenti nel binario |
| `elfinfo.py` | Architettura ed endianness di un ELF |
| `make_layouts.py` | Layout CocoStudio sostitutivi: copie di originali, scene, layout costruiti, cloni di widget, armature, testi |
| `resource_pack.py`, `resource_merge.py` | Pacchetto BGAD delle risorse generate e indice unito (con riserva di spazio per il ciclo rapido) |
| `import_ui_texts.py` | Testi `text/ui` originali dall'IPA 4.4.0 |
| `layout_tree.py`, `scene_tree.py` | Struttura di layout e scene |
| `import_orig_stages.py`, `make_jp_rooms.py` | Stage e stanze originali della storia dai dati JP 4.3.1 e 2016 (missioni 1-979) |
| `import_jp_coco.py` | Layout CocoStudio originali JP al posto di quelli generati (elenco `jp_coco_layouts.txt`) |
| `make_jp_enemies.py`, `deep_donors.py` | Grafiche originali dei nemici; texture mancanti ritrovate per contenuto in altri file della stessa creatura |

## Ringraziamenti

Questo restauro si regge sul lavoro di chi ha conservato e documentato il gioco molto prima di noi:

- **thethiny** — [KHUxTools](https://github.com/thethiny/KHUxTools) (strumenti per risorse e master data),
  [KHUx-Server](https://github.com/thethiny/KHUx-Server) (rifacimento del server e delle API, master data originali),
  [KHUx-Recomp](https://github.com/thethiny/KHUx-Recomp) (ricompilazione statica e decompilato del client 1.0.1),
  [Modding-Database](https://github.com/thethiny/Modding-Database). Gran parte di cio' che questo progetto fa si basa
  sui formati che ha documentato.
  **Senza thethiny questo progetto probabilmente non sarebbe mai nato.** I suoi strumenti hanno aperto i dati del
  gioco, il suo server ha dimostrato che riportarlo in vita era possibile e il suo lavoro pubblico ci ha dato la
  mappa che seguiamo dal primo giorno. Gliene siamo profondamente, sinceramente grati.
- **Roboloid** e **Ultimadei** — il [database KHUχ di Roboloid](https://roboloid.github.io/khux/) (dati delle medaglie,
  moltiplicatori, condizioni degli speciali, galleria degli asset).
- **KHUX Wiki** ([khuxwiki.com](https://www.khuxwiki.com/)) e **KH Wiki** ([khwiki.com](https://www.khwiki.com/)) —
  missioni, medaglie, speciali, eventi e immagini usati come riferimento.
- **ReLux Team** — ricerche su eventi, raid, Union Cross e campagne del gioco, l'archivio e l'indice delle notizie
  ufficiali, calcolatori fatti dai giocatori e indicazioni sui riferimenti della community, che guidano il restauro
  delle modalita' a evento.
  - **LuxHollow** — sviluppatore principale di ReLux e sostegno costante a questo progetto. Il suo pacchetto compagno
    ci ha dato un'istantanea tarda del master worldwide: calendario, righe delle quest e dei nemici degli eventi
    2018-2021 (Org XIII, The Keyblade War, eventi sfida) e il riferimento per stagioni e tabelloni del Coliseum,
    Union Cross, PvP, classifiche, tabelloni degli eventi e Booster.
  - **Drybomber** — membro del ReLux Team e il nostro tester piu' prolifico: decine di segnalazioni di bug dettagliate
    su ogni build. Ha fatto ricerche su eventi, Coliseum e Union Cross, ha archiviato gli avvisi ufficiali e ha fatto
    incontrare i progetti Re-Union X e ReLux.
  - Il ReLux Team ci ha anche condiviso, con il suo permesso, il suo indice delle grafiche dei nemici: nomina il record
    originale di ogni texture dei nemici, cosi' animazioni, attacchi speciali ed effetti di colpo dei nemici sono ora
    ricostruiti esattamente come li disegnava il gioco.
  - **Union Cross** poggia sul loro lavoro, riusato con il loro permesso: eventi, stage, premi e righe dei nemici
    2017-2021 dai loro dati worldwide tardi, e il loro server delle stanze (l'emulatore Photon `server/photon.js` e le
    route `/multi/*` di `server/multi.js`, adattati qui).
- **SmellyOctopus** ([YouTube](https://www.youtube.com/@SmellyOctopus)) — grazie per aver insegnato a tanti di noi a
  essere giocatori F2P consapevoli e per averci tenuto compagnia all'epoca con video pieni di gioia. Quei video di
  KHUX oggi ci aiutano moltissimo come riferimento e fonte di informazioni per il restauro.
- **Tester** (il ruolo Trusted del nostro Discord) — aryna, Bepporn, Chunchunmaru, Cynical, D3ADLY, Drybomber, emestus, JCastro, LuxHollow, Luxe, Maria, Mufi (Mufyaki), NanoCupcakes, numnums, O_Rob_IV, Pizzino Ossicino-Cristian, Richard(GUSTU), sjorakh14, Vincent Morietti (Sean), WizardOfCerne, Yozora Leonstrife: provano per primi ogni nuova build e
  segnalano cosa si rompe.

## Regole del repository

Il codice e la documentazione sono lavoro nostro, con licenza MIT ([LICENSE](LICENSE)), che copre solo
quelli. Alcuni file di dati contengono fatti e testi brevi ricavati da wiki e database della community,
citati in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md); i nomi di giochi, personaggi, medaglie e luoghi
servono solo a indicare con cosa lavora il codice e appartengono ai rispettivi proprietari.

Non vengono mai versionati APK, IPA, OBB, librerie native, asset, audio, né master data
di Square Enix — `.gitignore` li esclude. Chi vuole riprodurre il lavoro estrae il client
dal proprio dispositivo o dalla propria installazione; il progetto non lo fornisce né lo linka.
Gli strumenti di decodifica del formato dei pacchetti e di analisi del protettore restano privati.

Progetto **non commerciale**, a scopo di preservazione e interoperabilità con un servizio
dismesso.
