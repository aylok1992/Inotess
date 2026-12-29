const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

process.on('uncaughtException', (err) => {
  console.error('UNCAUGHT EXCEPTION:', err);
});

process.on('unhandledRejection', (reason) => {
  console.error('UNHANDLED REJECTION:', reason);
});

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static('public'));

// Короткая ссылка: /r/КОД -> viewer.html?room=КОД
app.get('/r/:code', (req, res) => {
  res.redirect(`/viewer.html?room=${encodeURIComponent(req.params.code)}`);
});

// Слоты зрителей: room -> { android: [null, null], ios: [null, null] }
const viewerSlots = new Map();

function getOccupiedSlots(room) {
  const slots = viewerSlots.get(room);
  if (!slots) return [];
  const occupied = [];
  if (slots.android[0]) occupied.push(1);
  if (slots.ios[0]) occupied.push(2);
  if (slots.android[1]) occupied.push(3);
  if (slots.ios[1]) occupied.push(4);
  return occupied;
}

function countViewers(room) {
  const roomObj = io.sockets.adapter.rooms.get(room);
  if (!roomObj) return 0;
  return [...roomObj].filter(id => {
    const s = io.sockets.sockets.get(id);
    return s && s.role === 'viewer';
  }).length;
}

io.on('connection', (socket) => {
  socket.on('join', (room, role) => {
    socket.room = room;
    socket.role = role;
    socket.join(room);
    socket.emit('joined', { room, role });

    if (role === 'viewer') {
      io.to(room).emit('viewer-online', { room });
      io.to(room).emit('viewer-count', { count: countViewers(room) });
    }
  });

  socket.on('consent', ({ room, platform, ts }) => {
    socket.platform = platform;

    if (!viewerSlots.has(room)) {
      viewerSlots.set(room, { android: [null, null], ios: [null, null] });
    }
    const slots = viewerSlots.get(room);
    const arr = slots[platform];
    let idx = arr.findIndex(s => s === null);
    if (idx === -1) idx = 0;
    arr[idx] = socket.id;
    socket.slot = idx;
    viewerSlots.set(room, slots);

    console.log(`[consent] room=${room} platform=${platform} ts=${ts}`);
    io.to(room).emit('viewer-slots', { slots: getOccupiedSlots(room) });
  });

  socket.on('viewer-input', ({ room, text, prev, diff }) => {
    io.to(room).emit('viewer-input', {
      text,
      prev,
      diff,
      ts: Date.now(),
    });
  });

  socket.on('clear-room', (room) => {
    if (socket.role !== 'magician') return;

    const socketsInRoom = io.sockets.adapter.rooms.get(room);
    if (socketsInRoom) {
      for (const socketId of socketsInRoom) {
        const s = io.sockets.sockets.get(socketId);
        if (s && s.role === 'viewer') {
          s.emit('room-cleared');
          s.disconnect(true);
        }
      }
    }
    // Сбрасываем слоты комнаты
    viewerSlots.set(room, { android: [null, null], ios: [null, null] });
    io.to(room).emit('viewer-slots', { slots: [] });
    io.to(room).emit('viewer-count', { count: 0 });
    io.to(room).emit('room-cleared');
  });

  socket.on('disconnect', () => {
    if (socket.room && socket.role === 'viewer') {
      const slots = viewerSlots.get(socket.room);
      if (slots && socket.platform) {
        const arr = slots[socket.platform];
        const i = arr.indexOf(socket.id);
        if (i !== -1) arr[i] = null;
        viewerSlots.set(socket.room, slots);
        io.to(socket.room).emit('viewer-slots', { slots: getOccupiedSlots(socket.room) });
      }
      io.to(socket.room).emit('viewer-offline', { room: socket.room });
      io.to(socket.room).emit('viewer-count', { count: countViewers(socket.room) });
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => console.log(`Server running on port ${PORT}`));
