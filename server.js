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
  socket.on('join', (room, role) => {
    socket.join(room);
    socket.emit('joined', { room, role });
  });

  // Фиксация согласия (лог)
  socket.on('consent', ({ room, platform, ts }) => {
    console.log(`[consent] room=${room} platform=${platform} ts=${ts}`);
  });

  // Live-трансляция ввода + история изменений
  socket.on('viewer-input', ({ room, text, prev, diff }) => {
    io.to(room).emit('viewer-input', {
      text,
      prev,
      diff,
      ts: Date.now(),
    });
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => console.log(`Server running on port ${PORT}`));
