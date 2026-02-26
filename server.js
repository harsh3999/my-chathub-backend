const express = require('express');
const http = require('http');
const cors = require('cors');

// Socket.IO ko simple tareeke se import (sabse safe way latest version ke liye)
const { Server } = require('socket.io');

const app = express();
app.use(cors({ origin: "*" }));

const server = http.createServer(app);

// io initialize karo
const io = new Server(server, {
  cors: {
    origin: "*",           // sab countries/browsers se allow
    methods: ["GET", "POST"]
  }
});

let waitingQueue = [];           // waiting users ka queue
const userRooms = new Map();     // socket.id → room name map

io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  // User queue join karega
  socket.on('joinQueue', () => {
    waitingQueue.push(socket.id);
    console.log('Waiting users:', waitingQueue.length);

    if (waitingQueue.length >= 2) {
      const user1 = waitingQueue.shift();
      const user2 = waitingQueue.shift();

      const room = `room-${Date.now()}`;

      userRooms.set(user1, room);
      userRooms.set(user2, room);

      io.to(user1).emit('matched', { room });
      io.to(user2).emit('matched', { room });

      console.log(`Matched: ${user1} and ${user2} in room ${room}`);
    }
  });

  // WebRTC signaling
  socket.on('offer', (data) => {
    socket.to(data.room).emit('offer', data);
  });

  socket.on('answer', (data) => {
    socket.to(data.room).emit('answer', data);
  });

  socket.on('ice-candidate', (data) => {
    socket.to(data.room).emit('ice-candidate', data);
  });

  // Text chat message
  socket.on('chatMessage', (data) => {
    io.to(data.room).emit('chatMessage', data);
  });

  // Leave ya Next button press
  socket.on('leaveRoom', ({ room, isNext }) => {
    const partnerId = Array.from(io.sockets.sockets.keys()).find(id => 
      userRooms.get(id) === room && id !== socket.id
    );

    if (partnerId) {
      io.to(partnerId).emit('partnerLeft');
    }

    userRooms.delete(socket.id);
    socket.leave(room);

    if (isNext) {
      socket.emit('goToQueue');  // client side pe queue join karega
    }

    console.log(`User left room: ${socket.id}`);
  });

  // Disconnect hone pe cleanup
  socket.on('disconnect', () => {
    const room = userRooms.get(socket.id);
    if (room) {
      const partnerId = Array.from(io.sockets.sockets.keys()).find(id => 
        userRooms.get(id) === room && id !== socket.id
      );
      if (partnerId) {
        io.to(partnerId).emit('partnerLeft');
      }
      userRooms.delete(socket.id);
    }

    waitingQueue = waitingQueue.filter(id => id !== socket.id);
    console.log('User disconnected:', socket.id);
  });
});

// Port Render.com pe env se lega, local pe 3001
const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`Backend server running on port ${PORT}`);
});