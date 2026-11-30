import {createMultiplayerServer} from '../src/games/weedopolis/multiplayer/http-service.mjs';
const directory=process.env.WEEDOPOLIS_DATA_DIR;
const origin=process.env.WEEDOPOLIS_ORIGIN;
if(!directory||!origin||!/^https:\/\//.test(origin))throw Error('Set WEEDOPOLIS_DATA_DIR and HTTPS WEEDOPOLIS_ORIGIN');
const port=Number(process.env.PORT||8080);
createMultiplayerServer({directory,origin}).listen(port,'0.0.0.0',()=>console.log('Weedopolis multiplayer service listening on '+port));
