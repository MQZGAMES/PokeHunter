# PokeHunter

Jogo de captura e batalha de criaturas em pixel art, no estilo dos RPGs portáteis clássicos, feito para o navegador. Mobile first, também funciona no PC e com controle.

**Jogar:** https://mqzgames.github.io/PokeHunter/

## O que tem na v1

- **Vila Aurora** (cidade) com casa, laboratório, Centro de Cura, Mercado e Ginásio.
- **Mata Selvagem** (área de caça) com 5 zonas: Campina, Lago Espelhado, Bosque Sombrio, Encosta Rochosa e Clareira Antiga, cada uma com níveis e criaturas diferentes.
- **30 criaturas originais** em 10 linhas evolutivas de 3 estágios, 10 tipos com tabela de eficácia.
- **Batalha por turnos**: golpes físicos, especiais e de status, PP, HP, acerto crítico, STAB, estágios de atributo, status (queimado, envenenado, paralisado, dormindo), prioridade e troca de criatura.
- **Captura** com 3 tipos de Esfera, chance baseada em HP, status e nível, animação de balanço.
- **Progressão**: XP (com XP compartilhado para a equipe), subida de nível, golpes novos (com escolha de qual esquecer) e evolução animada (pode ser interrompida).
- **Treinadores** com linha de visão, rival, revanches e Líder de Ginásio com insígnia.
- **Economia**: dinheiro, loja (comprar/vender), Centro de Cura, PC para guardar criaturas, Caçadex, Repelente.
- **Ciclo dia/noite** com iluminação dinâmica, vaga-lumes e criaturas noturnas.
- Músicas e efeitos sonoros chiptune gerados por código. Salvamento automático no navegador. PWA (instala e abre offline).

## Controles

- **Celular:** toque e arraste em qualquer lugar para andar (arraste mais longe para correr). Toque rápido para conversar/confirmar. Botão MENU no canto.
- **PC:** setas/WASD andam, Shift corre, Z/Espaço/Enter confirmam, X/Esc voltam, M abre o menu.
- **Controle:** direcional/analógico, A confirma, B volta, Start abre o menu.

## Desenvolvimento

```bash
npm install
npm run dev      # servidor local
npm test         # testes de lógica (batalha, captura, XP, evolução, loja, save)
npm run build    # typecheck + build de produção em dist/
```

Stack: TypeScript + Vite + Canvas 2D, sem engine. Toda a arte (criaturas, tiles, personagens) e o áudio são gerados por código.

As criaturas, nomes e arte são originais da MQZGAMES.
