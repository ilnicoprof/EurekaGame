const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.json());

// Serve static files from the "public" directory
app.use(express.static('public'));

// ========== DATA PERSISTENCE ==========
const DATA_DIR = path.join(__dirname, 'data');
const CLASSES_FILE = path.join(DATA_DIR, 'classes.json');
const PHRASES_FILE = path.join(DATA_DIR, 'phrases.json');

// Ensure data folder and files exist
if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
}

function loadClasses() {
    try {
        if (!fs.existsSync(CLASSES_FILE)) return {};
        const data = fs.readFileSync(CLASSES_FILE, 'utf8');
        return JSON.parse(data) || {};
    } catch (err) {
        console.error('Error loading classes.json:', err);
        return {};
    }
}

function saveClasses(classes) {
    try {
        fs.writeFileSync(CLASSES_FILE, JSON.stringify(classes, null, 2), 'utf8');
        return true;
    } catch (err) {
        console.error('Error saving classes.json:', err);
        return false;
    }
}

function loadPhrases() {
    try {
        if (!fs.existsSync(PHRASES_FILE)) return [];
        const data = fs.readFileSync(PHRASES_FILE, 'utf8');
        return JSON.parse(data) || [];
    } catch (err) {
        console.error('Error loading phrases.json:', err);
        return [];
    }
}

function savePhrases(phrases) {
    try {
        fs.writeFileSync(PHRASES_FILE, JSON.stringify(phrases, null, 2), 'utf8');
        return true;
    } catch (err) {
        console.error('Error saving phrases.json:', err);
        return false;
    }
}

// Helper to parse student lines from pasted text (e.g. "Marco, 10" or "Sofia")
function parseStudentsRawText(text) {
    if (!text || typeof text !== 'string') return [];
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const students = [];
    for (const line of lines) {
        const matchWithScore = line.match(/^(.+?)\s*[,—\-:]\s*(\d+)\s*$/);
        if (matchWithScore) {
            students.push({
                name: matchWithScore[1].trim(),
                score: parseInt(matchWithScore[2], 10) || 0
            });
        } else {
            students.push({
                name: line.trim(),
                score: 0
            });
        }
    }
    return students;
}

// ========== MULTI-ROOM SYSTEM ==========

// Store all active rooms: { roomCode: { ...roomState } }
const rooms = {};

// Generate a unique 6-character room code
function generateRoomCode() {
    let code;
    do {
        code = crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 6);
    } while (rooms[code]);
    return code;
}

// Create a fresh room state
function createRoomState(category, phrase, className, initialPlayers) {
    let players = [];
    if (Array.isArray(initialPlayers) && initialPlayers.length > 0) {
        players = initialPlayers.map((p, idx) => ({
            id: p.id || `p_${idx + 1}_${Date.now()}`,
            name: p.name || `Giocatore ${idx + 1}`,
            score: typeof p.score === 'number' ? p.score : 0,
            isTeam: !!p.isTeam,
            members: Array.isArray(p.members) ? p.members : []
        }));
    }

    return {
        category: category || '',
        phrase: phrase || '',
        className: className || '',
        players: players,
        activePlayerId: players.length > 0 ? players[0].id : null,
        keyboardState: { consonants: false, vowels: false },
        usedLetters: [],
        boardState: null,
        eurekaQueue: [],
        createdAt: Date.now(),
        lastActivity: Date.now()
    };
}

// Update room activity timestamp
function touchRoom(roomCode) {
    if (rooms[roomCode]) {
        rooms[roomCode].lastActivity = Date.now();
    }
}

// Clean up inactive rooms (older than 4 hours)
setInterval(() => {
    const FOUR_HOURS = 4 * 60 * 60 * 1000;
    const now = Date.now();
    for (const code of Object.keys(rooms)) {
        if (now - rooms[code].lastActivity > FOUR_HOURS) {
            console.log(`Cleaning up inactive room: ${code}`);
            delete rooms[code];
        }
    }
}, 60 * 60 * 1000); // Check every hour

// ========== REST API ==========

// Gestione Classi e Alunni: GET /api/classes
app.get('/api/classes', (req, res) => {
    const classes = loadClasses();
    res.json(classes);
});

// Gestione Classi e Alunni: POST /api/classes
app.post('/api/classes', (req, res) => {
    const { name, className, students, rawText, replace } = req.body;
    const targetName = (name || className || '').trim();
    if (!targetName) {
        return res.status(400).json({ error: 'Nome classe obbligatorio' });
    }

    let newStudents = [];
    if (Array.isArray(students)) {
        newStudents = students.map(s => ({
            name: typeof s === 'string' ? s.trim() : (s.name || '').trim(),
            score: typeof s.score === 'number' ? s.score : (parseInt(s.score, 10) || 0)
        })).filter(s => s.name.length > 0);
    } else if (typeof rawText === 'string') {
        newStudents = parseStudentsRawText(rawText);
    }

    const classes = loadClasses();
    const existingClass = classes[targetName];

    if (existingClass && !replace) {
        // Merge mode: keep existing students and their scores, append new ones, update scores if provided
        const existingStudents = existingClass.students || [];
        const merged = [...existingStudents];
        for (const newS of newStudents) {
            const idx = merged.findIndex(s => s.name.toUpperCase() === newS.name.toUpperCase());
            if (idx >= 0) {
                if (newS.score !== undefined && newS.score > 0) {
                    merged[idx].score = newS.score;
                }
            } else {
                merged.push(newS);
            }
        }
        classes[targetName] = {
            name: targetName,
            students: merged
        };
    } else {
        // Replace or new
        classes[targetName] = {
            name: targetName,
            students: newStudents
        };
    }

    saveClasses(classes);
    res.json({ success: true, class: classes[targetName] });
});

// Gestione Classi e Alunni: PUT /api/classes/:className/students
app.put('/api/classes/:className/students', (req, res) => {
    const className = req.params.className.trim();
    const { students } = req.body;
    if (!Array.isArray(students)) {
        return res.status(400).json({ error: 'Array students richiesto' });
    }
    const classes = loadClasses();
    const sanitizedStudents = students.map(s => ({
        name: (s.name || '').trim(),
        score: typeof s.score === 'number' ? s.score : (parseInt(s.score, 10) || 0)
    })).filter(s => s.name.length > 0);

    classes[className] = {
        name: className,
        students: sanitizedStudents
    };
    saveClasses(classes);
    res.json({ success: true, students: sanitizedStudents });
});

// Gestione Classi e Alunni: POST /api/classes/:className/apply-team-scores
// Motore dello split punti squadre: quota = Punti Squadra / N° Membri
app.post('/api/classes/:className/apply-team-scores', (req, res) => {
    const className = req.params.className.trim();
    const { teams, roundReset } = req.body;
    if (!Array.isArray(teams)) {
        return res.status(400).json({ error: 'Array teams richiesto' });
    }

    const classes = loadClasses();
    if (!classes[className]) {
        classes[className] = { name: className, students: [] };
    }

    const classObj = classes[className];
    const students = classObj.students || [];
    const splitSummary = [];

    teams.forEach(team => {
        const teamScore = typeof team.score === 'number' ? team.score : (parseInt(team.score, 10) || 0);
        const members = Array.isArray(team.members) ? team.members : [];
        const memberCount = members.length;
        const quota = memberCount > 0 ? Math.round(teamScore / memberCount) : 0;

        members.forEach(memberName => {
            const cleanName = memberName.trim();
            if (!cleanName) return;

            let student = students.find(s => s.name.toUpperCase() === cleanName.toUpperCase());
            if (!student) {
                student = { name: cleanName, score: 0 };
                students.push(student);
            }
            student.score = (student.score || 0) + quota;
        });

        splitSummary.push({
            teamName: team.name,
            teamScore,
            members,
            quotaPerMember: quota
        });
    });

    saveClasses(classes);
    res.json({
        success: true,
        splitSummary,
        updatedStudents: students,
        roundReset: !!roundReset
    });
});

// Gestione Classi: Svuota tutte le classi
const handleClearAllClasses = (req, res) => {
    saveClasses({});
    res.json({ success: true, message: 'Tutte le classi sono state svuotate' });
};
app.post('/api/classes/clear-all', handleClearAllClasses);
app.delete('/api/classes/clear-all', handleClearAllClasses);

// Gestione Classi e Alunni: DELETE /api/classes/:className
app.delete('/api/classes/:className', (req, res) => {
    const className = req.params.className.trim();
    const classes = loadClasses();
    if (classes[className]) {
        delete classes[className];
        saveClasses(classes);
        res.json({ success: true, message: `Classe ${className} eliminata` });
    } else {
        res.status(404).json({ error: 'Classe non trovata' });
    }
});

// Gestione Classi: Svuota/Azzera punteggi della classe
app.post('/api/classes/:className/reset-scores', (req, res) => {
    const className = req.params.className.trim();
    const classes = loadClasses();
    if (classes[className]) {
        (classes[className].students || []).forEach(s => s.score = 0);
        saveClasses(classes);
        res.json({ success: true, message: `Punteggi classe ${className} azzerati` });
    } else {
        res.status(404).json({ error: 'Classe non trovata' });
    }
});

// Gestione Database Frasi: GET /api/phrases
app.get('/api/phrases', (req, res) => {
    const { category, topic } = req.query;
    let phrases = loadPhrases();
    if (category && category.trim()) {
        const cat = category.trim().toUpperCase();
        phrases = phrases.filter(p => (p.category || '').toUpperCase() === cat);
    }
    if (topic && topic.trim()) {
        const top = topic.trim().toUpperCase();
        phrases = phrases.filter(p => (p.topic || '').toUpperCase() === top);
    }
    res.json(phrases);
});

// Gestione Database Frasi: POST /api/phrases (supporta testo multi-riga o array)
app.post('/api/phrases', (req, res) => {
    const { category, topic, phrase, rawText, phrases: phrasesList } = req.body;
    const phrases = loadPhrases();
    const added = [];

    const defaultCat = (category || 'GENERALE').trim().toUpperCase();
    const defaultTopic = (topic || '').trim();

    if (Array.isArray(phrasesList)) {
        for (const item of phrasesList) {
            const pText = (item.phrase || '').trim().toUpperCase();
            const pCat = (item.category || defaultCat).trim().toUpperCase();
            const pTopic = (item.topic || defaultTopic).trim();
            if (pText) {
                const newP = {
                    id: crypto.randomBytes(4).toString('hex'),
                    category: pCat,
                    topic: pTopic,
                    phrase: pText
                };
                phrases.push(newP);
                added.push(newP);
            }
        }
    } else if (rawText && typeof rawText === 'string') {
        const lines = rawText.split(/\r?\n/).map(l => l.trim().toUpperCase()).filter(Boolean);
        for (const line of lines) {
            const newP = {
                id: crypto.randomBytes(4).toString('hex'),
                category: defaultCat,
                topic: defaultTopic,
                phrase: line
            };
            phrases.push(newP);
            added.push(newP);
        }
    } else if (phrase && typeof phrase === 'string') {
        const lines = phrase.split(/\r?\n/).map(l => l.trim().toUpperCase()).filter(Boolean);
        for (const line of lines) {
            const newP = {
                id: crypto.randomBytes(4).toString('hex'),
                category: defaultCat,
                topic: defaultTopic,
                phrase: line
            };
            phrases.push(newP);
            added.push(newP);
        }
    }

    if (added.length === 0) {
        return res.status(400).json({ error: 'Nessuna frase valida inserita' });
    }

    savePhrases(phrases);
    res.json({ success: true, addedCount: added.length, added });
});

// Gestione Database Frasi: DELETE /api/phrases/:id
app.delete('/api/phrases/:id', (req, res) => {
    const id = req.params.id;
    let phrases = loadPhrases();
    const initLen = phrases.length;
    phrases = phrases.filter(p => p.id !== id);
    if (phrases.length < initLen) {
        savePhrases(phrases);
        res.json({ success: true, message: 'Frase eliminata' });
    } else {
        res.status(404).json({ error: 'Frase non trovata' });
    }
});

// Create a new room (accetta array opzionale players: { name, score, isTeam, members })
app.post('/api/create-room', (req, res) => {
    const { category, phrase, className, players } = req.body;

    if (!phrase || !phrase.trim()) {
        return res.status(400).json({ error: 'La frase è obbligatoria' });
    }

    const roomCode = generateRoomCode();
    rooms[roomCode] = createRoomState(
        category,
        phrase.trim().toUpperCase(),
        className ? className.trim() : '',
        players
    );

    console.log(`Room created: ${roomCode} — "${phrase}" — Classe: ${className || '-'} — Giocatori iniziali: ${(players || []).length}`);
    
    res.json({ roomCode });
});

// Check if a room exists
app.get('/api/room/:code', (req, res) => {
    const code = req.params.code.toUpperCase();
    if (rooms[code]) {
        res.json({ exists: true, category: rooms[code].category, className: rooms[code].className });
    } else {
        res.status(404).json({ exists: false });
    }
});

// ========== ROUTES ==========

// Teacher game page: /teacher?room=ABC123
app.get('/teacher', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'teacher.html'));
});

// Student join page: /join/:roomCode
app.get('/join/:roomCode', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'student.html'));
});

// Student generic page
app.get('/student', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'student.html'));
});

// Landing page (default)
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ========== SOCKET.IO ==========

io.on('connection', (socket) => {
    console.log('A user connected:', socket.id);
    
    let currentRoom = null;

    // Join a specific room
    socket.on('join_room', (roomCode, callback) => {
        if (!roomCode || typeof roomCode !== 'string') {
            if (typeof callback === 'function') {
                callback({ error: 'Stanza non trovata' });
            }
            return;
        }
        const code = roomCode.toUpperCase();
        if (!rooms[code]) {
            if (typeof callback === 'function') {
                callback({ error: 'Stanza non trovata' });
            }
            return;
        }
        
        currentRoom = code;
        socket.join(code);
        touchRoom(code);
        
        const room = rooms[code];
        
        // Send initial state to the new user
        socket.emit('keyboard_state_updated', room.keyboardState);
        socket.emit('used_letters_updated', room.usedLetters);
        if (room.boardState) {
            socket.emit('board_state_updated', room.boardState);
        }
        if (room.eurekaQueue.length > 0) {
            socket.emit('eureka_queue_updated', room.eurekaQueue);
        }
        // Send current players
        socket.emit('players_updated', room.players);
        
        if (typeof callback === 'function') {
            callback({ success: true, category: room.category, phrase: room.phrase, className: room.className });
        }
    });

    // Quando un alunno si collega
    socket.on('join_game', (playerName) => {
        if (!currentRoom || !rooms[currentRoom]) return;
        const room = rooms[currentRoom];
        touchRoom(currentRoom);
        
        // Aggiungi ai giocatori se non esiste già
        const existing = room.players.find(p => p.name.toUpperCase() === playerName.toUpperCase());
        if (!existing) {
            const newPlayer = { id: socket.id, name: playerName, score: 0, isTeam: false, members: [] };
            room.players.push(newPlayer);
            io.to(currentRoom).emit('players_updated', room.players);
        } else {
            // Aggiorna l'id del socket se il giocatore si è ricollegato
            existing.id = socket.id;
            io.to(currentRoom).emit('players_updated', room.players);
        }
    });

    // Quando l'insegnante cambia il turno
    socket.on('set_turn', (playerId) => {
        if (!currentRoom || !rooms[currentRoom]) return;
        const room = rooms[currentRoom];
        touchRoom(currentRoom);
        room.activePlayerId = playerId;
        io.to(currentRoom).emit('turn_changed', room.activePlayerId);
    });

    // Quando l'insegnante aggiorna i punti manualmente o risolve il gioco
    // Aggiornato per preservare i flag isTeam e l'array members quando il docente manipola i giocatori/squadre
    socket.on('sync_players', (updatedPlayers) => {
        if (!currentRoom || !rooms[currentRoom]) return;
        const room = rooms[currentRoom];
        touchRoom(currentRoom);
        room.players = (updatedPlayers || []).map(p => {
            const existing = room.players.find(old => old.id === p.id || (old.name && p.name && old.name.toUpperCase() === p.name.toUpperCase()));
            return {
                ...p,
                isTeam: p.isTeam !== undefined ? !!p.isTeam : (existing ? !!existing.isTeam : false),
                members: p.members !== undefined ? (Array.isArray(p.members) ? p.members : []) : (existing && Array.isArray(existing.members) ? existing.members : [])
            };
        });
        io.to(currentRoom).emit('players_updated', room.players);
    });

    // Quando l'insegnante attiva/disattiva le tastiere
    socket.on('set_keyboard_state', (state) => {
        if (!currentRoom || !rooms[currentRoom]) return;
        const room = rooms[currentRoom];
        touchRoom(currentRoom);
        room.keyboardState = state;
        io.to(currentRoom).emit('keyboard_state_updated', room.keyboardState);
    });

    // Quando l'insegnante sincronizza le lettere usate
    socket.on('sync_used_letters', (letters) => {
        if (!currentRoom || !rooms[currentRoom]) return;
        const room = rooms[currentRoom];
        touchRoom(currentRoom);
        room.usedLetters = letters;
        io.to(currentRoom).emit('used_letters_updated', room.usedLetters);
    });

    // Quando l'insegnante sincronizza lo stato del tabellone
    socket.on('sync_board_state', (state) => {
        if (!currentRoom || !rooms[currentRoom]) return;
        const room = rooms[currentRoom];
        touchRoom(currentRoom);
        room.boardState = state;
        io.to(currentRoom).emit('board_state_updated', room.boardState);
    });

    // Quando l'insegnante aggiorna la frase (nuova partita nella stessa stanza)
    socket.on('update_room_phrase', (data) => {
        if (!currentRoom || !rooms[currentRoom]) return;
        const room = rooms[currentRoom];
        touchRoom(currentRoom);
        if (data.category !== undefined) room.category = data.category;
        if (data.phrase !== undefined) room.phrase = data.phrase;
        if (data.className !== undefined) room.className = data.className;
        // Reset game state for new round
        room.usedLetters = [];
        room.boardState = null;
        room.eurekaQueue = [];
        room.keyboardState = { consonants: false, vowels: false };
        io.to(currentRoom).emit('keyboard_state_updated', room.keyboardState);
        io.to(currentRoom).emit('used_letters_updated', room.usedLetters);
        io.to(currentRoom).emit('eureka_queue_updated', []);
    });

    // Quando l'insegnante aggiorna solo categoria/classe senza cambiare la frase
    socket.on('update_room_meta', (data) => {
        if (!currentRoom || !rooms[currentRoom]) return;
        const room = rooms[currentRoom];
        touchRoom(currentRoom);
        if (data.category !== undefined) room.category = data.category;
        if (data.className !== undefined) room.className = data.className;
    });

    // === EUREKA! CODA PRENOTAZIONI ===
    socket.on('eureka_press', (data) => {
        if (!currentRoom || !rooms[currentRoom]) return;
        const room = rooms[currentRoom];
        touchRoom(currentRoom);
        const { playerName } = data;
        // Controlla se è già in coda
        const alreadyInQueue = room.eurekaQueue.some(e => e.playerName.toUpperCase() === playerName.toUpperCase());
        if (alreadyInQueue) return;
        room.eurekaQueue.push({ playerName, timestamp: Date.now() });
        console.log(`EUREKA! ${playerName} si è prenotato (posizione ${room.eurekaQueue.length}) (Room: ${currentRoom})`);
        io.to(currentRoom).emit('eureka_queue_updated', room.eurekaQueue);
    });

    // Rimuovi il primo dalla coda (il docente lo ha gestito)
    socket.on('eureka_dismiss', () => {
        if (!currentRoom || !rooms[currentRoom]) return;
        const room = rooms[currentRoom];
        touchRoom(currentRoom);
        room.eurekaQueue.shift();
        io.to(currentRoom).emit('eureka_queue_updated', room.eurekaQueue);
    });

    // Svuota tutta la coda
    socket.on('eureka_dismiss_all', () => {
        if (!currentRoom || !rooms[currentRoom]) return;
        const room = rooms[currentRoom];
        touchRoom(currentRoom);
        room.eurekaQueue = [];
        io.to(currentRoom).emit('eureka_queue_updated', []);
    });

    // Quando l'alunno sceglie una lettera
    socket.on('guess_letter', (data) => {
        if (!currentRoom || !rooms[currentRoom]) return;
        touchRoom(currentRoom);
        const { letter, playerId } = data;
        // Invia a tutti nella stanza per processare la mossa
        io.to(currentRoom).emit('letter_guessed', { letter, playerId });
    });

    // Disconnessione
    socket.on('disconnect', () => {
        console.log('User disconnected:', socket.id);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Eureka! server listening on port ${PORT}`);
});
