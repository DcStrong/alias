import {networkInterfaces} from 'node:os';
import {createGameServer} from '../../platform/server.js';
import svoyak from './module.js';

const addresses = Object.values(networkInterfaces()).flat()
  .filter(ip => ip.family === 'IPv4' && !ip.internal)
  .map(ip => ip.address);
const [address = addresses.length === 1 ? addresses[0] : undefined] = process.argv.slice(2);
if (!addresses.includes(address)) {
  throw new Error('Укажите IPv4-адрес Wi-Fi после play-lan.js. Адреса этого компьютера: ' + addresses.join(', '));
}
const {server} = createGameServer([svoyak]);
server.listen(Number(process.env.PORT || 0), address, () => {
  console.log(`Свояк в локальной сети: http://${address}:${server.address().port}/svoyak`);
});
