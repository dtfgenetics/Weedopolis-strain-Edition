import {createFileRoomStore} from '../src/games/weedopolis/multiplayer/file-room-store.mjs';
const directory=process.env.WEEDOPOLIS_DATA_DIR;
if(!directory||process.env.WEEDOPOLIS_OFFLINE_MAINTENANCE!=='confirmed')throw Error('Stop the service and set WEEDOPOLIS_DATA_DIR and WEEDOPOLIS_OFFLINE_MAINTENANCE=confirmed before maintenance');
const result=await createFileRoomStore(directory).pruneExpired();
console.log(JSON.stringify(result));if(result.invalid)process.exitCode=1;
