for (const tipo of ['evento','luogo']) {
 const url = new URL('/it/jsonapi/node/'+tipo,'https://www.distrettolaghi.it');
 url.searchParams.set('page[limit]','1');
 url.searchParams.set('fields[node--'+tipo+']','title,path,langcode');
 const r = await fetch(url,{signal:AbortSignal.timeout(15000),redirect:'error'});
 if (!r.ok) throw Error(tipo+' HTTP '+r.status);
 const n = (await r.json()).data?.[0];
 if (!n?.attributes?.path?.alias) throw Error('Alias assente per '+tipo);
 console.log(tipo,n.id,n.attributes);
}
