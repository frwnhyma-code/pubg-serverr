const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors());

const server = http.createServer(app);
const io = new Server(server, {
    cors: { origin: "*", methods: ["GET", "POST"] }
});

// طوابير الانتظار لأوضاع اللعب
const queues = {
    '1v1': [],
    '4v4': []
};

const rooms = {};

app.get('/', (req, res) => {
    res.send('PUBG TDM Warehouse Server is Running!');
});

io.on('connection', (socket) => {
    console.log('Player connected:', socket.id);

    socket.on('find_match', ({ user, mode }) => {
        const selectedMode = mode === '4v4' ? '4v4' : '1v1';
        const requiredPlayers = selectedMode === '1v1' ? 2 : 8;

        // إزالة اللاعب من أي طابور سابق
        queues['1v1'] = queues['1v1'].filter(p => p.socket.id !== socket.id);
        queues['4v4'] = queues['4v4'].filter(p => p.socket.id !== socket.id);

        queues[selectedMode].push({ socket, user });

        // إذا اكتمل العدد نبدأ المباراة فوراً
        if (queues[selectedMode].length >= requiredPlayers) {
            const matchPlayers = queues[selectedMode].splice(0, requiredPlayers);
            const roomId = 'room_' + Date.now();

            const formattedPlayers = matchPlayers.map((p, index) => {
                const team = index % 2 === 0 ? 'blue' : 'red';
                p.socket.join(roomId);
                return {
                    id: p.user.id,
                    socketId: p.socket.id,
                    name: p.user.name,
                    team
                };
            });

            rooms[roomId] = {
                mode: selectedMode,
                players: formattedPlayers
            };

            io.to(roomId).emit('match_found', {
                roomId,
                mode: selectedMode,
                players: formattedPlayers
            });
        }
    });

    // مزامنة حركة اللاعبين وإطلاق النار لحظياً
    socket.on('player_input', ({ roomId, state }) => {
        socket.to(roomId).emit('state_update', state);
    });

    socket.on('disconnect', () => {
        queues['1v1'] = queues['1v1'].filter(p => p.socket.id !== socket.id);
        queues['4v4'] = queues['4v4'].filter(p => p.socket.id !== socket.id);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`TDM Server running on port ${PORT}`);
});