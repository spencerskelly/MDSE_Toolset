/* Cooperative workspace exclusion. This is not an OS lock on external writers.
 * No timeout stealing, no automatic stale-lock removal. */
export interface WorkspaceLeaseRecord {schema:1;id:string;actor:string;operation:string;at:string}
export interface WorkspaceLeaseStore {
  acquire(record:WorkspaceLeaseRecord):Promise<boolean>;
  read():Promise<WorkspaceLeaseRecord|null>;
  release(record:WorkspaceLeaseRecord):Promise<void>;
}
export async function withWorkspaceLease<T>(store:WorkspaceLeaseStore,record:WorkspaceLeaseRecord,work:(assertOwned:()=>Promise<void>)=>Promise<T>):Promise<T>{
 if(record.schema!==1||!/^[A-Za-z0-9_-]{12,100}$/.test(record.id)||!/^[A-Za-z0-9_-]{3,80}$/.test(record.actor)||!record.operation||!record.at)throw Error("Invalid workspace lease identity");
 const expected={...record};
 if(!await store.acquire(expected))throw Error("Workspace lease occupied; inspect owner before retrying");
 const assertOwned=async()=>{if(JSON.stringify(await store.read())!==JSON.stringify(expected))throw Error("Workspace lease ownership lost");};
 try{await assertOwned();return await work(assertOwned);}
 finally{
  // An unknown or replaced lease must not be removed.
  await assertOwned();await store.release(expected);
 }
}
