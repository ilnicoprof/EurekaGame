const socket = io();

// ===== ROOM CODE =====
const urlParams = new URLSearchParams(window.location.search);
const roomCode = urlParams.get('room');

if (!roomCode) {
    // No room code, redirect to setup
    window.location.href = '/';
}

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
let currentPhrase = '';
let currentCategory = '';
let currentClassName = '';
let revealedLetters = new Set();

let players = [];
let activePlayerIndex = -1;
let serverKeyboardState = { consonants: false, vowels: false };
let usedLetters = [];

// Join the room on connect
socket.emit('join_room', roomCode, (response) => {
    if (response.error) {
        alert('Stanza non trovata! Verrai reindirizzato.');
        window.location.href = '/';
        return;
    }
    currentClassName = response.className || '';
    renderClassDisplay();
    // Set initial phrase and category from room
    if (response.phrase) {
        currentPhrase = response.phrase;
        currentCategory = response.category || '';
        renderBoard();
    }
});

function renderClassDisplay() {
    const classDisplayEl = document.getElementById('class-display');
    if (!classDisplayEl) return;
    if (currentClassName) {
        classDisplayEl.textContent = `🏫 Classe ${currentClassName}`;
        classDisplayEl.classList.remove('hidden');
    } else {
        classDisplayEl.classList.add('hidden');
    }
}

function broadcastUsedLetters() {
    socket.emit('sync_used_letters', usedLetters);
}

function buildBoardState() {
    if (!currentPhrase) return null;
    const words = currentPhrase.split(' ');
    const wordsData = words.map(word => {
        const chars = [];
        for (let i = 0; i < word.length; i++) {
            const char = word[i];
            const isLetter = /[A-Z]/.test(char);
            if (isLetter) {
                if (revealedLetters.has(char)) {
                    chars.push({ type: 'letter', revealed: true, char: char });
                } else {
                    chars.push({ type: 'letter', revealed: false });
                }
            } else {
                chars.push({ type: 'punctuation', char: char });
            }
        }
        return chars;
    });
    return { category: currentCategory, words: wordsData };
}

function broadcastBoardState() {
    const state = buildBoardState();
    if (state) {
        socket.emit('sync_board_state', state);
    }
}

socket.on('players_updated', (serverPlayers) => {
    players = serverPlayers;
    renderPlayers();
});

socket.on('keyboard_state_updated', (state) => {
    serverKeyboardState = state;
    updateTeacherKeyboardBtns();
});

socket.on('letter_guessed', (data) => {
    const { letter, playerId } = data;
    if (!usedLetters.includes(letter)) {
        handleGuess(letter);
        socket.emit('sync_players', players);
    }
});

// --- Gestione Audio ---
let audioCtx;

function initAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
}

function playRevealSound() {
    if (!audioCtx) initAudio();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    try {
        const osc = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1046.50, audioCtx.currentTime);
        gainNode.gain.setValueAtTime(0.3, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.5);
        osc.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.5);
    } catch(e) {}
}

function playErrorSound() {
    if (!audioCtx) initAudio();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    try {
        const osc = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(150, audioCtx.currentTime);
        gainNode.gain.setValueAtTime(0.2, audioCtx.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.3);
        osc.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.3);
    } catch(e) {}
}

function playWinSound() {
    if (!audioCtx) initAudio();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    try {
        const notes = [523.25, 659.25, 783.99, 1046.50];
        notes.forEach((freq, i) => {
            const osc = audioCtx.createOscillator();
            const gainNode = audioCtx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, audioCtx.currentTime + i * 0.1);
            gainNode.gain.setValueAtTime(0, audioCtx.currentTime + i * 0.1);
            gainNode.gain.linearRampToValueAtTime(0.3, audioCtx.currentTime + i * 0.1 + 0.05);
            gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + i * 0.1 + 0.5);
            osc.connect(gainNode);
            gainNode.connect(audioCtx.destination);
            osc.start(audioCtx.currentTime + i * 0.1);
            osc.stop(audioCtx.currentTime + i * 0.1 + 0.5);
        });
    } catch(e) {}
}

function playSadSound() {
    if (!audioCtx) initAudio();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    try {
        const osc = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();
        osc.type = 'triangle'; 
        osc.frequency.setValueAtTime(300, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(150, audioCtx.currentTime + 1);
        gainNode.gain.setValueAtTime(0.4, audioCtx.currentTime);
        gainNode.gain.linearRampToValueAtTime(0, audioCtx.currentTime + 1);
        osc.connect(gainNode);
        gainNode.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 1);
    } catch(e) {}
}

function playGrandWinSound() {
    if (!audioCtx) initAudio();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    try {
        const notes = [
            {f: 523.25, t: 0, d: 0.15},
            {f: 523.25, t: 0.15, d: 0.15},
            {f: 523.25, t: 0.3, d: 0.15},
            {f: 659.25, t: 0.45, d: 0.4},
            {f: 783.99, t: 0.85, d: 0.6}
        ];
        notes.forEach(note => {
            const osc = audioCtx.createOscillator();
            const gainNode = audioCtx.createGain();
            osc.type = 'square';
            osc.frequency.setValueAtTime(note.f, audioCtx.currentTime + note.t);
            gainNode.gain.setValueAtTime(0, audioCtx.currentTime + note.t);
            gainNode.gain.linearRampToValueAtTime(0.15, audioCtx.currentTime + note.t + 0.05);
            gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + note.t + note.d);
            osc.connect(gainNode);
            gainNode.connect(audioCtx.destination);
            osc.start(audioCtx.currentTime + note.t);
            osc.stop(audioCtx.currentTime + note.t + note.d);
        });
    } catch(e) {}
}

const boardEl = document.getElementById('board');
const settingsBtn = document.getElementById('settings-btn');
const modalEl = document.getElementById('teacher-modal');
const closeBtn = document.getElementById('close-modal-btn');
const saveBtn = document.getElementById('save-phrase-btn');
const phraseInput = document.getElementById('phrase-input');
const playersInput = document.getElementById('players-input');
const playersListEl = document.getElementById('players-list');
const classInput = document.getElementById('class-input');
const categoryInput = document.getElementById('category-input');
const categoryDisplay = document.getElementById('category-display');

const winScreen = document.getElementById('congratulations-screen');
const closeWinBtn = document.getElementById('close-win-btn');
const winnerText = document.getElementById('winner-text');
const toggleConsonantsBtn = document.getElementById('toggle-consonants-btn');
const toggleVowelsBtn = document.getElementById('toggle-vowels-btn');
const resetScoresBtn = document.getElementById('reset-scores-btn');
const studentLinkEl = document.getElementById('student-link-display');

// Show student link
if (studentLinkEl && roomCode) {
    const baseUrl = window.location.origin;
    studentLinkEl.textContent = `${baseUrl}/join/${roomCode}`;
    studentLinkEl.style.cursor = 'pointer';
    studentLinkEl.title = 'Clicca per copiare';
    studentLinkEl.addEventListener('click', () => {
        navigator.clipboard.writeText(studentLinkEl.textContent).then(() => {
            const orig = studentLinkEl.textContent;
            studentLinkEl.textContent = '✅ Copiato!';
            setTimeout(() => { studentLinkEl.textContent = orig; }, 1500);
        });
    });
}

if (resetScoresBtn) {
    resetScoresBtn.addEventListener('click', () => {
        players.forEach(p => p.score = 0);
        renderPlayers();
        socket.emit('sync_players', players);
    });
}

function sanitizeForFilename(text) {
    return (text || '')
        .trim()
        .replace(/[\\/:*?"<>|]/g, '')
        .replace(/\s+/g, '_');
}

const exportResultsBtn = document.getElementById('export-results-btn');
const winDownloadScoresBtn = document.getElementById('win-download-scores-btn');
const clearGameBtn = document.getElementById('clear-game-btn');
const winClearSessionBtn = document.getElementById('win-clear-session-btn');

async function downloadResultsAndLeaderboard() {
    if (players.length === 0 && !currentClassName) {
        showToast('Nessun dato da scaricare.', 'error');
        return;
    }

    const now = new Date();
    const dateFormatted = `${now.toLocaleDateString('it-IT')} ${now.toLocaleTimeString('it-IT')}`;

    const lines = [
        '========================================',
        '        RISULTATI PARTITA EUREKA!       ',
        '========================================',
        `Data e Ora:  ${dateFormatted}`,
        `Classe:      ${currentClassName || 'Non specificata'}`,
        `Categoria:   ${currentCategory || 'Generale'}`,
        `Frase:       ${currentPhrase || '-'}`,
        '----------------------------------------',
        'RISULTATI MANCHE CORRENTE:',
    ];

    if (players.length === 0) {
        lines.push('  (Nessun giocatore o squadra)');
    } else {
        const ranked = [...players].sort((a, b) => b.score - a.score);
        ranked.forEach((p, i) => {
            let label = `  ${i + 1}. ${p.name} — ${p.score} punti`;
            if (p.isTeam && Array.isArray(p.members) && p.members.length > 0) {
                label += ` (Componenti: ${p.members.join(', ')})`;
            }
            lines.push(label);
        });
    }

    // Prova a recuperare la classifica storica generale dal server
    if (currentClassName) {
        try {
            const res = await fetch('/api/classes');
            if (res.ok) {
                const allClasses = await res.json();
                const cls = allClasses[currentClassName];
                if (cls && Array.isArray(cls.students) && cls.students.length > 0) {
                    lines.push('');
                    lines.push('----------------------------------------');
                    lines.push(`CLASSIFICA GENERALE CLASSE ${currentClassName}:`);
                    const sortedClass = [...cls.students].sort((a, b) => (b.score || 0) - (a.score || 0));
                    sortedClass.forEach((s, idx) => {
                        lines.push(`  ${idx + 1}. ${s.name} — ${s.score || 0} punti`);
                    });
                }
            }
        } catch(e) {}
    }

    lines.push('');
    lines.push('========================================');
    lines.push('Creato con Eureka! — https://ilnicoprof.it');
    lines.push('========================================');

    const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;

    const classLabel = sanitizeForFilename(currentClassName) || 'Eureka';
    const dateStamp = now.toISOString().slice(0, 10);
    a.download = `Classifica_${classLabel}_${dateStamp}.txt`;

    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showToast('Classifica e punteggi scaricati!', 'success');
}

async function clearSessionAndEndGame() {
    if (!confirm('Sei sicuro di voler terminare la sessione e svuotare i dati della partita?')) {
        return;
    }

    // Offri il download se ci sono punti o giocatori
    if (players.some(p => p.score > 0)) {
        if (confirm('Vuoi scaricare la classifica e i punteggi prima di svuotare?')) {
            await downloadResultsAndLeaderboard();
            await new Promise(r => setTimeout(r, 600));
        }
    }

    // Svuota completamente l'archivio classi sul server per privacy
    try {
        await fetch('/api/classes/clear-all', { method: 'POST' });
    } catch (e) {}

    // Azzera i giocatori locali e notifica socket
    players.forEach(p => p.score = 0);
    renderPlayers();
    socket.emit('sync_players', players);

    showToast('Dati svuotati! Reindirizzamento...', 'info');
    setTimeout(() => {
        window.location.href = '/';
    }, 1200);
}

if (exportResultsBtn) {
    exportResultsBtn.addEventListener('click', downloadResultsAndLeaderboard);
}
if (winDownloadScoresBtn) {
    winDownloadScoresBtn.addEventListener('click', downloadResultsAndLeaderboard);
}
if (clearGameBtn) {
    clearGameBtn.addEventListener('click', clearSessionAndEndGame);
}
if (winClearSessionBtn) {
    winClearSessionBtn.addEventListener('click', clearSessionAndEndGame);
}

// Legge file esportato da Eureka (con classe, categoria e alunni/squadre)
function parseResultsTxt(text) {
    if (!text || typeof text !== 'string') return { className: '', category: '', students: [] };

    let className = '';
    let category = '';
    const studentsMap = new Map();
    const lines = text.split(/\r?\n/);
    let inGeneralLeaderboard = false;

    for (let rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;

        const classMatch = line.match(/^Classe:\s*(.+)$/i);
        if (classMatch && !className) {
            className = classMatch[1].trim().toUpperCase();
            continue;
        }

        const catMatch = line.match(/^Categoria:\s*(.+)$/i);
        if (catMatch && !category && catMatch[1].trim().toUpperCase() !== 'GENERALE') {
            category = catMatch[1].trim().toUpperCase();
            continue;
        }

        if (line.toUpperCase().includes('CLASSIFICA GENERALE')) {
            inGeneralLeaderboard = true;
            continue;
        }

        const rankedMatch = line.match(/^\s*\d+\.\s*(.+?)\s*[—-]\s*(\d+)\s*punti/i);
        if (rankedMatch) {
            let name = rankedMatch[1].trim();
            const score = parseInt(rankedMatch[2], 10) || 0;

            const compMatch = line.match(/\(Componenti:\s*(.+?)\)/i);
            if (compMatch && !inGeneralLeaderboard) {
                const members = compMatch[1].split(',').map(m => m.trim()).filter(Boolean);
                const quota = members.length > 0 ? Math.round(score / members.length) : score;
                members.forEach(m => {
                    const key = m.toUpperCase();
                    if (!studentsMap.has(key)) {
                        studentsMap.set(key, { name: m, score: quota });
                    }
                });
            } else if (!line.includes('(Componenti:')) {
                studentsMap.set(name.toUpperCase(), { name, score });
            }
            continue;
        }

        const simpleMatch = line.match(/^([A-Za-zÀ-ÿ0-9\s]+?)\s*[,—\-:]\s*(\d+)$/);
        if (simpleMatch && !line.startsWith('Data') && !line.startsWith('Classe') && !line.startsWith('Categoria') && !line.startsWith('Frase') && !line.startsWith('=')) {
            const name = simpleMatch[1].trim();
            const score = parseInt(simpleMatch[2], 10) || 0;
            studentsMap.set(name.toUpperCase(), { name, score });
            continue;
        }
    }

    return {
        className,
        category,
        students: Array.from(studentsMap.values())
    };
}

const importResultsBtn = document.getElementById('import-results-btn');
const importResultsInput = document.getElementById('import-results-input');
if (importResultsBtn && importResultsInput) {
    importResultsBtn.addEventListener('click', () => importResultsInput.click());

    importResultsInput.addEventListener('change', async () => {
        const file = importResultsInput.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async () => {
            const parsed = parseResultsTxt(String(reader.result));
            importResultsInput.value = '';

            if (parsed.students.length === 0) {
                showToast('Nessun alunno valido trovato nel file TXT.', 'error');
                return;
            }

            if (parsed.className && !currentClassName) {
                currentClassName = parsed.className;
                renderClassDisplay();
            }

            const targetClass = currentClassName || parsed.className;
            if (targetClass) {
                try {
                    await fetch('/api/classes', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            name: targetClass,
                            students: parsed.students,
                            replace: true
                        })
                    });
                } catch(e) {}
            }

            parsed.students.forEach(({ name, score }) => {
                const existing = players.find(p => p.name.toUpperCase() === name.toUpperCase());
                if (existing) {
                    existing.score = score;
                } else {
                    players.push({ name, score, isTeam: false, members: [] });
                }
            });

            if (activePlayerIndex === -1 && players.length > 0) activePlayerIndex = 0;

            renderPlayers();
            socket.emit('sync_players', players);
            showToast(`Importati ${parsed.students.length} alunni e punteggi dal file TXT!`, 'success');
        };
        reader.readAsText(file, 'utf-8');
    });
}

// --- Lettere sbagliate ---
const wrongLettersBtn = document.getElementById('wrong-letters-btn');
const wrongLettersPanel = document.getElementById('wrong-letters-panel');
const wrongLettersList = document.getElementById('wrong-letters-list');
const wrongLettersCount = document.getElementById('wrong-letters-count');

function getWrongLetters() {
    return usedLetters.filter(l => !revealedLetters.has(l));
}

function renderWrongLetters() {
    const wrong = getWrongLetters();

    if (wrong.length === 0) {
        wrongLettersList.textContent = 'Nessuna lettera sbagliata ancora.';
        wrongLettersList.classList.add('empty');
    } else {
        wrongLettersList.textContent = wrong.join('  ');
        wrongLettersList.classList.remove('empty');
    }

    wrongLettersCount.textContent = wrong.length;
    wrongLettersCount.classList.toggle('hidden', wrong.length === 0);
}

wrongLettersBtn.addEventListener('click', () => {
    renderWrongLetters();
    wrongLettersPanel.classList.toggle('hidden');
});

document.addEventListener('click', (e) => {
    if (wrongLettersPanel.classList.contains('hidden')) return;
    if (e.target === wrongLettersBtn || wrongLettersBtn.contains(e.target)) return;
    if (wrongLettersPanel.contains(e.target)) return;
    wrongLettersPanel.classList.add('hidden');
});

toggleConsonantsBtn.addEventListener('click', () => {
    serverKeyboardState.consonants = !serverKeyboardState.consonants;
    updateTeacherKeyboardBtns();
    socket.emit('set_keyboard_state', serverKeyboardState);
});

toggleVowelsBtn.addEventListener('click', () => {
    serverKeyboardState.vowels = !serverKeyboardState.vowels;
    updateTeacherKeyboardBtns();
    socket.emit('set_keyboard_state', serverKeyboardState);
});

function updateTeacherKeyboardBtns() {
    if (serverKeyboardState.consonants) {
        toggleConsonantsBtn.textContent = '🔤 Consonanti ON';
        toggleConsonantsBtn.style.borderColor = '#10b981';
        toggleConsonantsBtn.style.color = '#10b981';
        toggleConsonantsBtn.style.backgroundColor = 'rgba(16, 185, 129, 0.2)';
    } else {
        toggleConsonantsBtn.textContent = '🔤 Consonanti OFF';
        toggleConsonantsBtn.style.borderColor = '#ef4444';
        toggleConsonantsBtn.style.color = '#ef4444';
        toggleConsonantsBtn.style.backgroundColor = 'transparent';
    }

    if (serverKeyboardState.vowels) {
        toggleVowelsBtn.textContent = '🅰️ Vocali ON';
        toggleVowelsBtn.style.borderColor = '#10b981';
        toggleVowelsBtn.style.color = '#10b981';
        toggleVowelsBtn.style.backgroundColor = 'rgba(16, 185, 129, 0.2)';
    } else {
        toggleVowelsBtn.textContent = '🅰️ Vocali OFF';
        toggleVowelsBtn.style.borderColor = '#ef4444';
        toggleVowelsBtn.style.color = '#ef4444';
        toggleVowelsBtn.style.backgroundColor = 'transparent';
    }
}

function renderBoard() {
    if (!currentPhrase) {
        boardEl.innerHTML = `<div class="empty-state">Clicca sull'ingranaggio in alto a destra per iniziare!</div>`;
        return;
    }
    
    boardEl.innerHTML = '';
    
    if (currentCategory) {
        categoryDisplay.textContent = currentCategory;
        categoryDisplay.classList.remove('hidden');
    } else {
        categoryDisplay.classList.add('hidden');
    }

    const words = currentPhrase.split(' ');
    
    words.forEach((word) => {
        const wordEl = document.createElement('div');
        wordEl.className = 'word';
        
        for (let i = 0; i < word.length; i++) {
            const char = word[i];
            const isLetter = /[A-Z]/.test(char);
            
            const tileEl = document.createElement('div');
            
            if (isLetter) {
                tileEl.className = `tile ${revealedLetters.has(char) ? 'revealed' : ''}`;
                tileEl.dataset.char = char;
                tileEl.innerHTML = `
                    <div class="tile-inner">
                        <div class="tile-front"></div>
                        <div class="tile-back">${char}</div>
                    </div>
                `;
            } else {
                tileEl.className = 'tile punctuation';
                tileEl.innerHTML = `
                    <div class="tile-inner">
                        <div class="tile-front">${char}</div>
                        <div class="tile-back">${char}</div>
                    </div>
                `;
            }
            wordEl.appendChild(tileEl);
        }
        boardEl.appendChild(wordEl);
    });
    
    // Sincronizza il tabellone con gli studenti
    broadcastBoardState();
}

function renderPlayers() {
    if (players.length === 0) {
        playersListEl.innerHTML = `<div class="empty-players">Nessun giocatore.<br>Aggiungili dalle impostazioni o aspetta che si colleghino.</div>`;
        return;
    }

    playersListEl.innerHTML = '';
    players.forEach((player, index) => {
        const card = document.createElement('div');
        card.className = `player-card ${activePlayerIndex === index ? 'active' : ''}`;
        
        card.addEventListener('click', (e) => {
            if (!e.target.classList.contains('score-btn')) {
                activePlayerIndex = index;
                renderPlayers();
                if (players[index]) {
                    socket.emit('set_turn', players[index].id);
                }
            }
        });

        // Tag Squadra se il giocatore è una squadra
        if (player.isTeam || (player.members && player.members.length > 0)) {
            const teamBadge = document.createElement('div');
            teamBadge.className = 'team-badge-tag';
            teamBadge.textContent = '👥 SQUADRA';
            card.appendChild(teamBadge);
        }

        const infoRow = document.createElement('div');
        infoRow.className = 'player-info';
        
        const nameEl = document.createElement('div');
        nameEl.className = 'player-name';
        nameEl.textContent = player.name;
        
        const scoreEl = document.createElement('div');
        scoreEl.className = 'player-score';
        scoreEl.textContent = player.score;

        infoRow.appendChild(nameEl);
        infoRow.appendChild(scoreEl);
        card.appendChild(infoRow);

        // Se ha componenti (membri della squadra), mostra i tag colorati
        if (player.members && player.members.length > 0) {
            const chipsDiv = document.createElement('div');
            chipsDiv.className = 'team-members-chips';
            player.members.forEach(m => {
                const chip = document.createElement('span');
                chip.className = 'team-member-chip';
                chip.textContent = `👤 ${m}`;
                chipsDiv.appendChild(chip);
            });
            card.appendChild(chipsDiv);
        }

        const controlsRow = document.createElement('div');
        controlsRow.className = 'score-controls';

        const minusBtn = document.createElement('button');
        minusBtn.className = 'score-btn minus';
        minusBtn.textContent = '-1';
        minusBtn.title = "Sottrai 1 punto";
        minusBtn.addEventListener('click', () => {
            player.score = Math.max(0, player.score - 1);
            renderPlayers();
            socket.emit('sync_players', players);
        });

        const plusBtn = document.createElement('button');
        plusBtn.className = 'score-btn plus';
        plusBtn.textContent = '+1';
        plusBtn.title = "Aggiungi 1 punto";
        plusBtn.addEventListener('click', () => {
            player.score += 1;
            renderPlayers();
            socket.emit('sync_players', players);
        });

        const plus5Btn = document.createElement('button');
        plus5Btn.className = 'score-btn plus';
        plus5Btn.textContent = '+5';
        plus5Btn.title = "Aggiungi 5 punti";
        plus5Btn.addEventListener('click', () => {
            player.score += 5;
            renderPlayers();
            socket.emit('sync_players', players);
        });

        controlsRow.appendChild(minusBtn);
        controlsRow.appendChild(plusBtn);
        controlsRow.appendChild(plus5Btn);

        card.appendChild(controlsRow);
        
        playersListEl.appendChild(card);
    });
}

function handleGuess(letter) {
    if (!currentPhrase) return;
    
    if (!usedLetters.includes(letter)) {
        usedLetters.push(letter);
        broadcastUsedLetters();
        renderWrongLetters();
    } else {
        return; // Letter already used
    }
    
    if (currentPhrase.includes(letter)) {
        revealedLetters.add(letter);
        
        const tiles = document.querySelectorAll(`.tile[data-char="${letter}"]`);
        
        if (activePlayerIndex >= 0 && players[activePlayerIndex]) {
            players[activePlayerIndex].score += tiles.length;
            renderPlayers();
        }
        
        tiles.forEach((tile, index) => {
            setTimeout(() => {
                tile.classList.add('revealed');
                playRevealSound();
                broadcastBoardState();
            }, index * 150);
        });
        
        setTimeout(checkWin, tiles.length * 150 + 600);
    } else {
        playErrorSound();
    }
}

function checkWin() {
    const lettersInPhrase = new Set([...currentPhrase].filter(char => /[A-Z]/.test(char)));
    let hasWon = true;
    lettersInPhrase.forEach(letter => {
        if (!revealedLetters.has(letter)) hasWon = false;
    });
    
    if (hasWon) {
        playWinSound();
        const tiles = document.querySelectorAll('.tile-back');
        tiles.forEach((tile, index) => {
            setTimeout(() => {
                tile.style.transition = 'all 0.3s ease';
                tile.style.backgroundColor = '#fbbf24'; 
                tile.style.color = '#000';
                tile.style.borderColor = '#f59e0b';
                tile.style.transform = 'rotateY(180deg) scale(1.1)';
                
                setTimeout(() => {
                    tile.style.backgroundColor = 'var(--tile-bg)';
                    tile.style.color = 'var(--tile-text)';
                    tile.style.borderColor = '#000';
                    tile.style.transform = 'rotateY(180deg) scale(1)';
                }, 400);
            }, index * 50);
        });
    }
}

settingsBtn.addEventListener('click', () => {
    modalEl.classList.remove('hidden');
    classInput.value = currentClassName;
    phraseInput.value = currentPhrase;
    categoryInput.value = currentCategory;
    playersInput.value = players.map(p => p.name).join(', ');
    phraseInput.focus();
});

closeBtn.addEventListener('click', () => {
    modalEl.classList.add('hidden');
});

saveBtn.addEventListener('click', () => {
    const newPhrase = phraseInput.value.trim().toUpperCase();
    const newCategory = categoryInput.value.trim().toUpperCase();
    const newClassName = classInput.value.trim();

    if (newCategory !== currentCategory) {
        currentCategory = newCategory;
    }
    currentClassName = newClassName;
    renderClassDisplay();

    if (newPhrase && newPhrase !== currentPhrase) {
        currentPhrase = newPhrase;
        revealedLetters.clear();
        usedLetters = [];
        broadcastUsedLetters();
        renderWrongLetters();
        wrongLettersPanel.classList.add('hidden');
        renderBoard();
        // Notify server about the new phrase
        socket.emit('update_room_phrase', { category: currentCategory, phrase: currentPhrase, className: currentClassName });
    } else if (newCategory !== currentCategory || currentPhrase) {
        renderBoard();
        socket.emit('update_room_meta', { category: currentCategory, className: currentClassName });
    }
    
    const namesStr = playersInput.value.trim();
    if (namesStr) {
        const names = namesStr.split(',').map(n => n.trim()).filter(n => n);
        
        const newPlayers = [];
        names.forEach(name => {
            const existing = players.find(p => p.name.toUpperCase() === name.toUpperCase());
            if (existing) {
                newPlayers.push(existing);
            } else {
                newPlayers.push({ name, score: 0 });
            }
        });
        players = newPlayers;
        
        if (players.length > 0 && activePlayerIndex === -1) {
            activePlayerIndex = 0;
        } else if (activePlayerIndex >= players.length) {
            activePlayerIndex = players.length > 0 ? 0 : -1;
        }
        
        renderPlayers();
    } else {
        players = [];
        activePlayerIndex = -1;
        renderPlayers();
    }
    
    initAudio();
    
    modalEl.classList.add('hidden');
});

modalEl.addEventListener('click', (e) => {
    if (e.target === modalEl) {
        modalEl.classList.add('hidden');
    }
});

// Gestione della soluzione
function checkSolution(guess, inputEl) {
    initAudio();
    if (!currentPhrase) return;
    
    const cleanCurrent = currentPhrase.replace(/[^A-Z]/g, '');
    const cleanGuess = guess.trim().toUpperCase().replace(/[^A-Z]/g, '');
    
    if (cleanGuess === cleanCurrent && cleanCurrent.length > 0) {
        playGrandWinSound();
        
        let unrevealedCount = 0;
        const allLetters = [...currentPhrase].filter(char => /[A-Z]/.test(char));
        allLetters.forEach(letter => {
            if (!revealedLetters.has(letter)) {
                unrevealedCount++;
            }
        });
        
        const lettersInPhrase = new Set([...currentPhrase].filter(char => /[A-Z]/.test(char)));
        lettersInPhrase.forEach(letter => revealedLetters.add(letter));
        
        const tiles = document.querySelectorAll('.tile:not(.punctuation)');
        tiles.forEach((tile) => {
            tile.classList.add('revealed');
        });
        
        broadcastBoardState();
        
        if (activePlayerIndex >= 0 && players[activePlayerIndex]) {
            winnerText.innerHTML = `Complimenti <b>${players[activePlayerIndex].name}</b>!<br>Hai dato la soluzione esatta!`;
            players[activePlayerIndex].score += unrevealedCount;
            renderPlayers();
            socket.emit('sync_players', players);
        } else {
            winnerText.textContent = "Hai indovinato la soluzione esatta!";
        }
        
        // Hide eureka banner and clear queue if it was open
        eurekaBanner.classList.add('hidden');
        socket.emit('eureka_dismiss_all');

        winScreen.classList.remove('hidden');
        if (inputEl) inputEl.value = '';
        
    } else {
        playSadSound();
        if (inputEl) {
            inputEl.classList.add('error-shake');
            setTimeout(() => {
                inputEl.classList.remove('error-shake');
            }, 500);
        }
    }
}

closeWinBtn.addEventListener('click', () => {
    winScreen.classList.add('hidden');
});

// === EUREKA! CODA PRENOTAZIONI ===
const eurekaBanner = document.getElementById('eureka-banner');
const eurekaPlayerName = document.getElementById('eureka-player-name');
const eurekaDismissBtn = document.getElementById('eureka-dismiss-btn');
const eurekaDismissAllBtn = document.getElementById('eureka-dismiss-all-btn');
const eurekaQueueList = document.getElementById('eureka-queue-list');
const eurekaQueueItems = document.getElementById('eureka-queue-items');
const eurekaSolutionInput = document.getElementById('eureka-solution-input');
const eurekaSolveBtn = document.getElementById('eureka-solve-btn');

let eurekaQueue = [];

function playEurekaSound() {
    if (!audioCtx) initAudio();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    try {
        const notes = [
            {f: 523.25, t: 0, d: 0.12},
            {f: 659.25, t: 0.08, d: 0.12},
            {f: 783.99, t: 0.16, d: 0.12},
            {f: 1046.50, t: 0.24, d: 0.12},
            {f: 1318.51, t: 0.32, d: 0.5},
        ];
        notes.forEach(note => {
            const osc = audioCtx.createOscillator();
            const gainNode = audioCtx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(note.f, audioCtx.currentTime + note.t);
            gainNode.gain.setValueAtTime(0, audioCtx.currentTime + note.t);
            gainNode.gain.linearRampToValueAtTime(0.25, audioCtx.currentTime + note.t + 0.03);
            gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + note.t + note.d);
            osc.connect(gainNode);
            gainNode.connect(audioCtx.destination);
            osc.start(audioCtx.currentTime + note.t);
            osc.stop(audioCtx.currentTime + note.t + note.d);
        });
    } catch(e) {}
}

function renderEurekaQueue() {
    if (eurekaQueue.length === 0) {
        eurekaBanner.classList.add('hidden');
        return;
    }

    // Mostra il banner con il primo in coda
    const first = eurekaQueue[0];
    eurekaPlayerName.innerHTML = `<b>${first.playerName}</b> si è prenotato per la soluzione!`;
    eurekaBanner.classList.remove('hidden');

    // Auto-seleziona il primo giocatore in coda
    const eurekaIdx = players.findIndex(p => p.name.toUpperCase() === first.playerName.toUpperCase());
    if (eurekaIdx !== -1) {
        activePlayerIndex = eurekaIdx;
        renderPlayers();
        if (players[eurekaIdx]) {
            socket.emit('set_turn', players[eurekaIdx].id);
        }
    }

    // Mostra lista coda se ci sono altri dopo il primo
    if (eurekaQueue.length > 1) {
        eurekaQueueList.style.display = 'block';
        eurekaQueueItems.innerHTML = '';
        // Mostra dal secondo in poi
        for (let i = 1; i < eurekaQueue.length; i++) {
            const item = document.createElement('div');
            item.className = 'queue-item';
            item.innerHTML = `<span class="queue-pos">${i + 1}</span> ${eurekaQueue[i].playerName}`;
            eurekaQueueItems.appendChild(item);
        }
    } else {
        eurekaQueueList.style.display = 'none';
    }

    // Aggiorna testo pulsante
    if (eurekaQueue.length > 1) {
        eurekaDismissBtn.textContent = `▶ Avanti (${eurekaQueue.length - 1} in coda)`;
    } else {
        eurekaDismissBtn.textContent = '✕ Chiudi';
    }
}

socket.on('eureka_queue_updated', (queue) => {
    const wasEmpty = eurekaQueue.length === 0;
    eurekaQueue = queue;
    
    // Suona solo quando arriva una nuova prenotazione
    if (queue.length > 0 && (wasEmpty || queue.length > eurekaQueue.length)) {
        initAudio();
        playEurekaSound();
    }
    
    renderEurekaQueue();
});

eurekaDismissBtn.addEventListener('click', () => {
    socket.emit('eureka_dismiss');
    if (eurekaSolutionInput) eurekaSolutionInput.value = '';
});

eurekaDismissAllBtn.addEventListener('click', () => {
    socket.emit('eureka_dismiss_all');
    if (eurekaSolutionInput) eurekaSolutionInput.value = '';
});

if (eurekaSolveBtn) {
    eurekaSolveBtn.addEventListener('click', () => {
        checkSolution(eurekaSolutionInput.value, eurekaSolutionInput);
    });
}

if (eurekaSolutionInput) {
    eurekaSolutionInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            checkSolution(eurekaSolutionInput.value, eurekaSolutionInput);
        }
    });
}

renderBoard();
renderPlayers();


// ==========================================================================
// TOAST NOTIFICATIONS
// ==========================================================================
function showToast(msg, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `toast-notice ${type}`;
    toast.textContent = msg;
    container.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(15px)';
        setTimeout(() => toast.remove(), 300);
    }, 2600);
}

// ==========================================================================
// 1. REGISTRA IN CLASSIFICA (Fine Manche)
// ==========================================================================
const registerScoresBtn = document.getElementById('register-scores-btn');
const modalRegisterScores = document.getElementById('modal-register-scores');
const closeRegisterScoresBtn = document.getElementById('close-register-scores-btn');
const cancelRegisterScoresBtn = document.getElementById('cancel-register-scores-btn');
const confirmRegisterScoresBtn = document.getElementById('confirm-register-scores-btn');
const registerClassName = document.getElementById('register-class-name');
const registerTeamsContainer = document.getElementById('register-teams-container');
const registerResetRoundCheck = document.getElementById('register-reset-round-check');

if (registerScoresBtn) {
    registerScoresBtn.addEventListener('click', () => {
        if (!currentClassName) {
            showToast('Nessuna classe associata a questa partita!', 'error');
            return;
        }
        if (players.length === 0) {
            showToast('Nessun giocatore o squadra presente.', 'error');
            return;
        }

        registerClassName.textContent = currentClassName;
        registerTeamsContainer.innerHTML = '';

        players.forEach((player, pIdx) => {
            const card = document.createElement('div');
            card.className = 'team-card-editable';
            card.dataset.playerIdx = pIdx;

            const isTeam = player.isTeam || (player.members && player.members.length > 0);
            const members = Array.isArray(player.members) && player.members.length > 0 ? player.members : [player.name];
            const memberCount = members.length;
            const quota = memberCount > 0 ? Math.round(player.score / memberCount) : player.score;

            const header = document.createElement('div');
            header.style.display = 'flex';
            header.style.justifyContent = 'space-between';
            header.style.alignItems = 'center';

            header.innerHTML = `
                <div>
                    <span style="font-weight: 800; font-size: 1.15rem; color: var(--accent-color);">${player.name}</span>
                    ${isTeam ? '<span class="team-badge-tag" style="margin-left: 8px;">👥 Squadra</span>' : ''}
                </div>
                <div style="font-size: 1.25rem; font-weight: 800; color: #EF7D00;">
                    ${player.score} punti manche
                </div>
            `;
            card.appendChild(header);

            if (isTeam && player.members && player.members.length > 0) {
                const chipsDiv = document.createElement('div');
                chipsDiv.className = 'team-members-chips';
                player.members.forEach(m => {
                    const chip = document.createElement('span');
                    chip.className = 'team-member-chip';
                    chip.textContent = `👤 ${m}`;
                    chipsDiv.appendChild(chip);
                });
                card.appendChild(chipsDiv);
            }

            const quotaRow = document.createElement('div');
            quotaRow.style.display = 'flex';
            quotaRow.style.alignItems = 'center';
            quotaRow.style.gap = '10px';
            quotaRow.style.marginTop = '10px';
            quotaRow.style.background = '#f8fafc';
            quotaRow.style.padding = '8px 14px';
            quotaRow.style.borderRadius = '8px';
            quotaRow.style.border = '1px solid #e2e8f0';

            quotaRow.innerHTML = `
                <span style="font-weight: 700; font-size: 0.95rem; color: var(--text-secondary);">
                    Quota calcolata per ciascun alunno (${player.score} / ${memberCount}):
                </span>
                <input type="number" class="score-edit-input team-quota-input" value="${quota}" min="0" style="background: #ffffff; border: 1.5px solid #cbd5e1; font-size: 1.05rem;">
                <span style="font-weight: 800; color: var(--accent-color);">punti</span>
            `;
            card.appendChild(quotaRow);

            registerTeamsContainer.appendChild(card);
        });

        modalRegisterScores.classList.remove('hidden');
    });
}

function closeRegisterModal() {
    if (modalRegisterScores) modalRegisterScores.classList.add('hidden');
}

if (closeRegisterScoresBtn) closeRegisterScoresBtn.addEventListener('click', closeRegisterModal);
if (cancelRegisterScoresBtn) cancelRegisterScoresBtn.addEventListener('click', closeRegisterModal);

if (confirmRegisterScoresBtn) {
    confirmRegisterScoresBtn.addEventListener('click', async () => {
        if (!currentClassName) return;

        const teamCards = registerTeamsContainer.querySelectorAll('.team-card-editable');
        const teamsPayload = [];

        teamCards.forEach(card => {
            const pIdx = parseInt(card.dataset.playerIdx, 10);
            const player = players[pIdx];
            if (!player) return;

            const quotaInput = card.querySelector('.team-quota-input');
            const customQuota = quotaInput ? (parseInt(quotaInput.value, 10) || 0) : 0;
            const members = Array.isArray(player.members) && player.members.length > 0 ? player.members : [player.name];
            const adjustedScore = customQuota * members.length;

            teamsPayload.push({
                name: player.name,
                score: adjustedScore,
                members: members
            });
        });

        const resetRound = registerResetRoundCheck.checked;

        confirmRegisterScoresBtn.disabled = true;
        confirmRegisterScoresBtn.textContent = '⏳ Salvataggio...';

        try {
            const res = await fetch(`/api/classes/${encodeURIComponent(currentClassName)}/apply-team-scores`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    teams: teamsPayload,
                    roundReset: resetRound
                })
            });

            if (res.ok) {
                showToast(`Punti accreditati alla classe ${currentClassName}!`, 'success');
                if (resetRound) {
                    players.forEach(p => p.score = 0);
                    renderPlayers();
                    socket.emit('sync_players', players);
                }
                closeRegisterModal();
            } else {
                const data = await res.json();
                showToast(data.error || 'Errore salvataggio punteggi', 'error');
            }
        } catch (e) {
            showToast('Errore di connessione', 'error');
        } finally {
            confirmRegisterScoresBtn.disabled = false;
            confirmRegisterScoresBtn.textContent = '✅ Accredita Punti';
        }
    });
}

// ==========================================================================
// 2. CLASSIFICA ALUNNI DURANTE LA PARTITA
// ==========================================================================
const classLeaderboardBtn = document.getElementById('class-leaderboard-btn');
const modalClassLeaderboard = document.getElementById('modal-class-leaderboard');
const closeGameLeaderboardBtn = document.getElementById('close-game-leaderboard-btn');
const gameLeaderboardClassName = document.getElementById('game-leaderboard-class-name');
const gameLeaderboardStudentsCount = document.getElementById('game-leaderboard-students-count');
const gameLeaderboardTbody = document.getElementById('game-leaderboard-tbody');
const btnSaveGameLeaderboard = document.getElementById('btn-save-game-leaderboard');

let gameLeaderboardStudents = [];

async function loadAndRenderGameLeaderboard() {
    if (!currentClassName) {
        showToast('Nessuna classe associata alla partita!', 'error');
        return;
    }

    try {
        const res = await fetch('/api/classes');
        if (res.ok) {
            const allClasses = await res.json();
            const target = allClasses[currentClassName];
            gameLeaderboardClassName.textContent = `Classe ${currentClassName}`;
            gameLeaderboardStudents = target && Array.isArray(target.students) ? [...target.students] : [];
            renderGameLeaderboardTable();
            modalClassLeaderboard.classList.remove('hidden');
        }
    } catch (e) {
        showToast('Errore caricamento classifica', 'error');
    }
}

function renderGameLeaderboardTable() {
    gameLeaderboardStudentsCount.textContent = `${gameLeaderboardStudents.length} alunni`;
    const sorted = [...gameLeaderboardStudents].sort((a, b) => (b.score || 0) - (a.score || 0));

    gameLeaderboardTbody.innerHTML = '';
    if (sorted.length === 0) {
        gameLeaderboardTbody.innerHTML = `<tr><td colspan="3" style="text-align: center; color: var(--text-secondary); padding: 25px;">Nessun alunno trovato.</td></tr>`;
        return;
    }

    sorted.forEach((student, index) => {
        const tr = document.createElement('tr');

        // Rank con medaglie
        const tdRank = document.createElement('td');
        tdRank.style.textAlign = 'center';
        const rankPill = document.createElement('span');
        rankPill.className = 'rank-pill';
        if (index === 0) { rankPill.classList.add('gold'); rankPill.innerHTML = '🥇'; }
        else if (index === 1) { rankPill.classList.add('silver'); rankPill.innerHTML = '🥈'; }
        else if (index === 2) { rankPill.classList.add('bronze'); rankPill.innerHTML = '🥉'; }
        else { rankPill.textContent = index + 1; }
        tdRank.appendChild(rankPill);

        // Name
        const tdName = document.createElement('td');
        const nameInput = document.createElement('input');
        nameInput.className = 'student-name-edit';
        nameInput.value = student.name;
        nameInput.addEventListener('change', (e) => {
            student.name = e.target.value.trim();
        });
        tdName.appendChild(nameInput);

        // Score with +1/-1
        const tdScore = document.createElement('td');
        tdScore.style.textAlign = 'center';
        const scoreBox = document.createElement('div');
        scoreBox.style.display = 'inline-flex';
        scoreBox.style.alignItems = 'center';
        scoreBox.style.gap = '4px';

        const minusBtn = document.createElement('button');
        minusBtn.type = 'button';
        minusBtn.className = 'score-btn minus';
        minusBtn.style.padding = '2px 8px';
        minusBtn.style.fontSize = '0.9rem';
        minusBtn.textContent = '-1';
        minusBtn.addEventListener('click', () => {
            student.score = Math.max(0, (student.score || 0) - 1);
            scoreInput.value = student.score;
        });

        const scoreInput = document.createElement('input');
        scoreInput.type = 'number';
        scoreInput.className = 'score-edit-input';
        scoreInput.value = student.score || 0;
        scoreInput.addEventListener('change', (e) => {
            student.score = parseInt(e.target.value, 10) || 0;
        });

        const plusBtn = document.createElement('button');
        plusBtn.type = 'button';
        plusBtn.className = 'score-btn plus';
        plusBtn.style.padding = '2px 8px';
        plusBtn.style.fontSize = '0.9rem';
        plusBtn.textContent = '+1';
        plusBtn.addEventListener('click', () => {
            student.score = (student.score || 0) + 1;
            scoreInput.value = student.score;
        });

        scoreBox.appendChild(minusBtn);
        scoreBox.appendChild(scoreInput);
        scoreBox.appendChild(plusBtn);
        tdScore.appendChild(scoreBox);

        tr.appendChild(tdRank);
        tr.appendChild(tdName);
        tr.appendChild(tdScore);
        gameLeaderboardTbody.appendChild(tr);
    });
}

if (classLeaderboardBtn) {
    classLeaderboardBtn.addEventListener('click', loadAndRenderGameLeaderboard);
}

if (closeGameLeaderboardBtn) {
    closeGameLeaderboardBtn.addEventListener('click', () => {
        modalClassLeaderboard.classList.add('hidden');
    });
}

if (btnSaveGameLeaderboard) {
    btnSaveGameLeaderboard.addEventListener('click', async () => {
        if (!currentClassName) return;

        try {
            const res = await fetch(`/api/classes/${encodeURIComponent(currentClassName)}/students`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ students: gameLeaderboardStudents })
            });

            if (res.ok) {
                showToast('Classifica aggiornata con successo!', 'success');
                modalClassLeaderboard.classList.add('hidden');
            } else {
                showToast('Errore nel salvataggio della classifica', 'error');
            }
        } catch (e) {
            showToast('Errore di connessione', 'error');
        }
    });
}

// ==========================================================================
// 3. DATABASE FRASI NELLA BARRA IN ALTO (Durante la Partita)
// ==========================================================================
const phrasesNavBtn = document.getElementById('phrases-nav-btn');
const modalPhrasesGame = document.getElementById('modal-phrases-game');
const closePhrasesGameBtn = document.getElementById('close-phrases-game-btn');
const gamePhrasesSearch = document.getElementById('game-phrases-search');
const gamePhrasesCatFilter = document.getElementById('game-phrases-cat-filter');
const gamePhrasesList = document.getElementById('game-phrases-list');

let gamePhrasesData = [];

async function openGamePhrasesModal() {
    try {
        const res = await fetch('/api/phrases');
        if (res.ok) {
            gamePhrasesData = await res.json();
            populateGamePhrasesCatFilter();
            renderGamePhrasesList();
            modalPhrasesGame.classList.remove('hidden');
        }
    } catch (e) {
        showToast('Errore caricamento database frasi', 'error');
    }
}

function populateGamePhrasesCatFilter() {
    const cats = [...new Set(gamePhrasesData.map(p => (p.category || 'GENERALE').toUpperCase()))].sort();
    gamePhrasesCatFilter.innerHTML = '<option value="">Tutte le Categorie</option>';
    cats.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c;
        opt.textContent = c;
        gamePhrasesCatFilter.appendChild(opt);
    });
}

function renderGamePhrasesList() {
    const query = (gamePhrasesSearch.value || '').trim().toUpperCase();
    const cat = (gamePhrasesCatFilter.value || '').trim().toUpperCase();

    const filtered = gamePhrasesData.filter(p => {
        const matchQ = !query || p.phrase.toUpperCase().includes(query) || (p.category && p.category.toUpperCase().includes(query));
        const matchC = !cat || (p.category && p.category.toUpperCase() === cat);
        return matchQ && matchC;
    });

    gamePhrasesList.innerHTML = '';
    if (filtered.length === 0) {
        gamePhrasesList.innerHTML = `<p style="text-align: center; color: var(--text-secondary); padding: 25px;">Nessuna frase trovata.</p>`;
        return;
    }

    filtered.forEach(p => {
        const item = document.createElement('div');
        item.className = 'phrase-item-card';

        const left = document.createElement('div');
        left.style.display = 'flex';
        left.style.flexDirection = 'column';
        left.style.gap = '4px';
        left.style.flex = '1';

        const badge = document.createElement('span');
        badge.className = 'phrase-badge';
        badge.textContent = p.category || 'GENERALE';

        const text = document.createElement('div');
        text.className = 'phrase-text';
        text.textContent = p.phrase;

        left.appendChild(badge);
        left.appendChild(text);

        const useBtn = document.createElement('button');
        useBtn.className = 'primary-btn btn-compact';
        useBtn.textContent = '✓ Usa Frase';
        useBtn.addEventListener('click', () => {
            currentPhrase = p.phrase;
            currentCategory = p.category || '';
            revealedLetters.clear();
            usedLetters = [];
            broadcastUsedLetters();
            renderWrongLetters();
            if (wrongLettersPanel) wrongLettersPanel.classList.add('hidden');
            renderBoard();

            socket.emit('update_room_phrase', {
                category: currentCategory,
                phrase: currentPhrase,
                className: currentClassName
            });

            modalPhrasesGame.classList.add('hidden');
            showToast('Nuova frase applicata al gioco!', 'success');
        });

        item.appendChild(left);
        item.appendChild(useBtn);
        gamePhrasesList.appendChild(item);
    });
}

if (phrasesNavBtn) phrasesNavBtn.addEventListener('click', openGamePhrasesModal);
if (closePhrasesGameBtn) closePhrasesGameBtn.addEventListener('click', () => modalPhrasesGame.classList.add('hidden'));
if (gamePhrasesSearch) gamePhrasesSearch.addEventListener('input', renderGamePhrasesList);
if (gamePhrasesCatFilter) gamePhrasesCatFilter.addEventListener('change', renderGamePhrasesList);

// Chiudi modali cliccando all'esterno
[modalRegisterScores, modalClassLeaderboard, modalPhrasesGame].forEach(modal => {
    if (modal) {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.classList.add('hidden');
            }
        });
    }
});
