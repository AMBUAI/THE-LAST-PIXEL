const express = require('express');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

app.disable('x-powered-by');

app.use(express.static(__dirname, {
  dotfiles: 'ignore',
  index: 'index.html',
  setHeaders: (res, filePath) => {
    if (/\.(html|css|js)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    }
  }
}));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.use((req, res) => {
  if (req.method === 'GET' && !/\.[a-z0-9]+$/i.test(req.path)) {
    return res.redirect('/');
  }
  return res.status(404).send('Not found');
});

app.listen(PORT, HOST, () => {
  console.log(`LAST PIXEL server listening on http://${HOST}:${PORT}`);
});
