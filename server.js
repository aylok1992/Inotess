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

io.on('connection', (socket) => {
  socket.on('join', (room, role) => {
    socket.room = room;
    socket.role = role;
    socket.join(room);
    socket.emit('joined', { room, role });

    if (role === 'viewer') {
      io.to(room).emit('viewer-online', { room });
    }
  });

  socket.on('consent', ({ room, platform, ts }) => {
    console.log(`[consent] room=${room} platform=${platform} ts=${ts}`);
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
    io.to(room).emit('room-cleared');
  });

  socket.on('disconnect', () => {
    if (socket.room && socket.role === 'viewer') {
      io.to(socket.room).emit('viewer-offline', { room: socket.room });
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => console.log(`Server running on port ${PORT}`));
