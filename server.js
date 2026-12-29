const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static('public'));

// Короткая ссылка: /r/КОД -> viewer.html?room=КОД
app.get('/r/:code', (req, res) => {
  res.redirect(`/viewer.html?room=${encodeURIComponent(req.params.code)}`);
});

io.on('connection', (socket) => {
  let joinedRoom = null;
  let joinedRole = null;

  socket.on('join', (room, role) => {
    joinedRoom = room;
    joinedRole = role;
    socket.join(room);
    socket.emit('joined', { room, role });

    // Если зритель — сообщаем фокуснику, что он онлайн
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

  socket.on('disconnect', () => {
    if (joinedRoom && joinedRole === 'viewer') {
      io.to(joinedRoom).emit('viewer-offline', { room: joinedRoom });
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => console.log(`Server running on port ${PORT}`));
