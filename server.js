const WebSocket = require('ws');
const wss = new WebSocket.Server({ port: process.env.PORT || 3000 });

// Хранилище комнат
// { "room_1": { players: { id: ws } } }
const rooms = {};

// Генератор уникального ID
function generateId() {
    return Math.random().toString(36).substr(2, 9);
}

// Разослать всем в комнате кроме отправителя
function broadcast(room, senderId, data) {
    if (!rooms[room]) return;
    Object.entries(rooms[room].players).forEach(([id, ws]) => {
        if (id !== senderId && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify(data));
        }
    });
}

// Разослать всем включая отправителя
function broadcastAll(room, data) {
    if (!rooms[room]) return;
    Object.values(rooms[room].players).forEach(ws => {
        if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify(data));
        }
    });
}

wss.on('connection', (ws) => {
    const playerId = generateId();
    let currentRoom = null;

    console.log(`Игрок подключился: ${playerId}`);

    ws.on('message', (raw) => {
        let msg;
        try {
            msg = JSON.parse(raw);
        } catch (e) {
            return; // игнорируем кривые пакеты
        }

        switch (msg.type) {

            // Игрок заходит в комнату
            case 'join':
                const roomName = msg.room || 'default';
                currentRoom = roomName;

                // Создаём комнату если нет
                if (!rooms[roomName]) {
                    rooms[roomName] = { players: {} };
                }

                // Добавляем игрока
                rooms[roomName].players[playerId] = ws;

                // Говорим игроку его ID
                ws.send(JSON.stringify({
                    type: 'joined',
                    id: playerId,
                    // Шлём список уже существующих игроков
                    players: Object.keys(rooms[roomName].players)
                                   .filter(id => id !== playerId)
                }));

                // Говорим остальным что кто-то зашёл
                broadcast(roomName, playerId, {
                    type: 'player_joined',
                    id: playerId
                });

                console.log(`${playerId} зашёл в комнату ${roomName}`);
                break;

            // Игрок шлёт своё состояние (позиция, угол, и т.д.)
            case 'state':
                broadcast(currentRoom, playerId, {
                    type: 'state',
                    id: playerId,
                    data: msg.data  // просто пересылаем, не трогаем
                });
                break;

            // Игрок шлёт событие (выстрел, смерть, и т.д.)
            case 'event':
                broadcast(currentRoom, playerId, {
                    type: 'event',
                    id: playerId,
                    name: msg.name,
                    data: msg.data  // просто пересылаем
                });
                break;
        }
    });

    ws.on('close', () => {
        if (currentRoom && rooms[currentRoom]) {
            delete rooms[currentRoom].players[playerId];

            // Говорим остальным что игрок вышел
            broadcast(currentRoom, playerId, {
                type: 'player_left',
                id: playerId
            });

            // Удаляем пустую комнату
            if (Object.keys(rooms[currentRoom].players).length === 0) {
                delete rooms[currentRoom];
            }
        }
        console.log(`Игрок отключился: ${playerId}`);
    });
});

console.log('Сервер запущен!');