import { obterStartupAtiva } from '../servicos/servicoAutenticacao.js?v=20261205';

const id = new URLSearchParams(location.search).get('id') || obterStartupAtiva()?.id;
const destino = new URL('minhas-startups.html', location.href);
if (id) destino.searchParams.set('id', id);
location.replace(destino);
