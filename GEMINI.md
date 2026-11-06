# Direttive di Progetto per Antigravity: Eureka! 6.0

Questo file definisce le istruzioni permanenti per qualsiasi conversazione o sessione di lavoro sui progetti **Eureka 6.0** e **Eureka 6.0 - Lite** situati nella cartella `c:\Users\user\Programmazione in locale\EUREKA!`.

---

## 1. Importazione Automatica di Appunti / PDF Didattici

Quando il docente/utente fornisce uno o più file PDF contenenti appunti di lezione (es. `@[... - Appunti.pdf]`) o chiede di aggiungere nuovi argomenti:

1. **Nome dell'Argomento (`topic`)**:
   - È esattamente il nome del file escluso ` - Appunti.pdf` (e senza prefissi numerici se presenti).
   - Esempi:
     - `Sistema nervoso - Appunti.pdf` -> `topic: "Sistema nervoso"`
     - `Apparato riproduttore - Appunti.pdf` -> `topic: "Apparato riproduttore"`
     - `Metodo, grandezze e misure - Appunti.pdf` -> `topic: "Metodo, grandezze e misure"`
     - `Gli stati di aggregazione della materia - Appunti.pdf` -> `topic: "Gli stati di aggregazione della materia"`
     - `Dentro la materia - Appunti.pdf` -> `topic: "L'Atomo"`
     - `La materia si trasforma - Appunti.pdf` -> `topic: "Le Reazioni Chimiche"`

2. **Materia (`category`)**:
   - Le materie permesse nel gioco sono **esclusivamente 4**:
     - `GEOMETRIA`
     - `SCIENZE`
     - `ARITMETICA`
     - `ALGEBRA`
   - Se il percorso del PDF contiene una delle materie (es. `\SCIENZE\`), viene assegnata automaticamente quella materia.

3. **Regole di Formulazione delle Frasi**:
   - Leggere tutte le slide/pagine del PDF.
   - Trasformare gli appunti in frasi complete, scorrevoli e chiare (20-30 frasi per argomento).
   - **TUTTO IN MAIUSCOLO**.
   - **NESSUN DUE PUNTI** (`:`): trasformare gli elenchi puntati o appunti schematici (es. `ATOMO: LA PARTE...`) in frasi discorsive naturali (es. `L'ATOMO È LA PARTE...`).
   - Evitare formule chimiche con pedici/apici o simboli criptici: usare i nomi delle sostanze o descrizioni in italiano (es. `IL METANO È L'IDROCARBURO PIÙ SEMPLICE ED È IL GAS COMBUSTIBILE DEI NOSTRI FORNELLI`).
   - Mantenere la punteggiatura pulita (apostrofi corretti, lettere accentate `È`, `À`, `Ò`, `Ù`, `Ì`).

4. **Destinazione del Database**:
   - Salvare le frasi con id univoci (es. `sci_nerv_01`, `sci_ripr_01`, ecc.) in:
     - `c:\Users\user\Programmazione in locale\EUREKA!\Eureka 6.0\data\phrases.json`
     - `c:\Users\user\Programmazione in locale\EUREKA!\Eureka 6.0 - Lite\data\phrases.json`
   - Sincronizzare sempre entrambe le cartelle (`Eureka 6.0` e `Eureka 6.0 - Lite`).

---

## 2. Regole di Gioco & Integrità Dati

1. **Database Classi (`data/classes.json`)**:
   - All'avvio del docente non ci devono essere classi d'esempio predefinite.
   - Prima di qualsiasi push su Git o chiusura, `data/classes.json` deve rimanere **vuoto**: `{}`.
   - Il docente può salvare/esportare in TXT e ricaricare da TXT tramite i pulsanti dedicati.

2. **Modalità Studente**:
   - Due schede chiare all'accesso studente:
     - **Partita LIM (Multigiocatore)** con codice stanza.
     - **Modalità Solitario (Allenamento Individuale)**.
   - Nella modalità solitario lo studente seleziona prima la **Materia** e poi l'**Argomento** (`topic`).
   - **Nessuno spoiler**: lo studente NON deve mai vedere o scegliere il testo della frase in anticipo; la frase viene estratta casualmente dal topic scelto.
   - **Economia Punti e Vocali**:
     - Consonanti: gratuite, attribuiscono `+15` punti per ogni lettera indovinata.
     - Vocali (`A, E, I, O, U`): costano `25` punti l'una. Se i punti sono `< 25`, i tasti delle vocali sono bloccati con badge `25pt`. Raggiunti 25 punti si sbloccano con bagliore dorato.
     - 5 cuori (vite): un errore = -1 cuore. Risolvi Frase = bonus `+50` punti.
     - Valutazione a stelle (1-3 ⭐) a fine partita.

3. **Pannello Docente**:
   - Nel selettore frasi, il docente vede la frase per intero con materia e argomento.
   - Nessuna generazione casuale di materie esterne.
   - Gestione squadre con Drag & Drop degli alunni tra le squadre e la panchina.

