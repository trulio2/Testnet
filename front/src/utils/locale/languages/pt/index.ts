import { type ITranslations } from '@/types'

export const pt: ITranslations = {
  pages: {
    home: {},
    wallet: {
      title: 'Carteira',
      description:
        'Fundos simulados para testes. USD garante BTC/USD, as ações e o ouro, e BRL garante USD/BRL. USD comprado ou vendido no spot de USD/BRL usa este mesmo saldo em USD.',
      reset: 'Redefinir conta',
      resetConfirm:
        'Redefinir a conta? Os saldos voltam aos valores iniciais, e posições, saldos spot, ordens abertas, execuções, histórico de fundos, desempenho e estratégias ao vivo serão apagados.'
    },
    backtest: {
      title: 'Backtest',
      description:
        'Teste uma estratégia em preços passados e veja como ela teria se saído.'
    },
    performance: {
      title: 'Desempenho',
      description: 'Como suas operações se saíram desde {time} UTC.',
      partial:
        'Como suas operações se saíram desde {time} UTC. Execuções mais antigas não são mais guardadas.'
    },
    changelog: {}
  },
  nav: {
    home: 'Início',
    backtest: 'Backtest',
    performance: 'Desempenho',
    wallet: 'Carteira',
    changelog: 'Changelog'
  },

  components: {
    backtest: {
      strategy: 'Estratégia',
      saved: 'Estratégias salvas',
      name: 'Nome',
      new: 'Nova',
      chooseTemplate: 'Começar com',
      duplicate: 'Duplicar',
      copyName: '{name} (cópia)',
      delete: 'Excluir',
      deleteConfirm: 'Excluir a estratégia "{name}"?',
      templates: {
        weeklyPivots: 'Comprar quedas da semana, vender na alta',
        averageCross: 'Cruzamento de média móvel',
        targetAndStop: 'Queda com alvo e stop',
        trendDips: 'Quedas em tendência de alta',
        scaleIn: 'Comprar mais conforme cai',
        breakout: 'Rompimento mensal',
        blank: 'Estratégia em branco'
      },
      templateNotes: {
        weeklyPivots:
          'Compra abaixo da média de 120 dias e do S3 semanal. Vende uma parte acima do R1 semanal.',
        averageCross:
          'Compra quando o preço cruza para cima da média de 50 dias e vende quando cruza de volta.',
        targetAndStop:
          'Compra uma queda abaixo da média de 20 dias. Vende 10% acima do preço de compra, ou 5% abaixo.',
        trendDips:
          'Compra acima da média de 200 dias quando o preço também está abaixo da de 20 dias ou do S1 semanal. Vende se a tendência acabar.',
        scaleIn:
          'Compra abaixo do S1 semanal, mais abaixo do S2 e ainda mais abaixo do S3. Vende acima do R1 e do R2.',
        breakout:
          'Compra quando o preço cruza para cima do R1 mensal e vende quando volta para baixo do pivô mensal.',
        blank: 'Uma regra de compra para mudar como quiser.'
      },
      sides: { buy: 'Comprar', sell: 'Vender' },
      sideTitles: { buy: 'Quando comprar', sell: 'Quando vender' },
      ruleTitles: {
        buy: 'Regra de compra {number}',
        sell: 'Regra de venda {number}'
      },
      addRule: {
        buy: 'Adicionar regra de compra',
        sell: 'Adicionar regra de venda'
      },
      removeRule: 'Remover {title}',
      or: 'ou',
      addCondition: 'Adicionar condição',
      removeCondition: 'Remover condição',
      needs: { required: 'Obrigatória', optional: 'Opcional' },
      comparisons: {
        below: 'abaixo de',
        above: 'acima de',
        crossesBelow: 'cruza para baixo de',
        crossesAbove: 'cruza para cima de'
      },
      subjects: {
        price: 'Preço',
        rsi: 'RSI',
        macd: 'MACD',
        ichimokuCross: 'Linha de conversão do Ichimoku'
      },
      bollingerBands: {
        lower: 'banda inferior',
        basis: 'banda do meio',
        upper: 'banda superior'
      },
      ichimokuLines: {
        cloudTop: 'topo da nuvem',
        cloudBottom: 'fundo da nuvem',
        conversion: 'linha de conversão',
        base: 'linha de base',
        leadingA: 'leading span A',
        leadingB: 'leading span B',
        lagging: 'preço no lagging span'
      },
      macdLines: { signal: 'linha de sinal', zero: 'zero' },
      baseLine: 'linha de base',
      targets: {
        movingAverage: 'média móvel',
        bollinger: 'banda de Bollinger',
        ichimoku: 'Ichimoku',
        pivot: 'nível de pivô',
        price: 'preço fixo',
        averageCost: 'meu preço médio de compra'
      },
      descriptions: {
        movingAverage: '{method} {length} ({timeframe})',
        pivot: '{type} {level} ({period})',
        averageCost: 'preço médio de compra {percent}%',
        optional: 'pelo menos {count} de ({conditions})',
        bollinger: 'Bollinger {band} {length}, {multiplier} ({timeframe})',
        ichimoku: 'Ichimoku {line} {periods} ({timeframe})',
        ichimokuCross:
          'Ichimoku conversão {conversion} e base {base} ({timeframe})',
        conversionLine:
          'Linha de conversão do Ichimoku {periods} ({timeframe})',
        baseLine: 'linha de base {periods}',
        rsi: 'RSI {length} ({timeframe})',
        macd: 'MACD {periods} ({timeframe})'
      },
      atLeast: 'Pelo menos',
      ofOptional: 'das condições opcionais ({count}) devem ser verdadeiras',
      sizes: {
        percentOfCapital: '% do dinheiro inicial',
        percentOfCash: '% do dinheiro restante',
        amount: '{quote}',
        percentOfHolding: '% do que eu tenho',
        quantity: '{base}'
      },
      repeats: {
        once: 'uma vez, até as condições mudarem',
        every: 'de novo enquanto valer, a cada'
      },
      candles: 'candles',
      fields: {
        need: 'Obrigatória ou opcional',
        comparison: 'Comparação',
        target: 'Comparar com',
        price: 'Preço',
        percent: 'Porcentagem acima ou abaixo',
        method: 'Tipo de média',
        length: 'Período da média',
        averageTimeframe: 'Tamanho do candle',
        subject: 'O que verificar',
        rsiLength: 'Período do RSI',
        rsiLevel: 'Nível do RSI',
        deviations: 'desvios',
        band: 'Banda',
        line: 'Linha',
        fast: 'rápido',
        slow: 'lento',
        signal: 'sinal',
        conversion: 'conversão',
        base: 'base',
        leadingB: 'span B',
        displacement: 'deslocamento',
        periods: 'período',
        pivotPeriod: 'Período do pivô',
        pivotType: 'Tipo de pivô',
        level: 'Nível do pivô',
        minOptional: 'Condições opcionais necessárias',
        size: 'Tamanho',
        sizeUnit: 'Tipo de tamanho',
        repeat: 'Com que frequência',
        candles: 'Candles entre repetições'
      },
      timingNote:
        'As regras são verificadas quando um candle fecha e executadas na abertura do próximo. Se regras de compra e venda valerem juntas, só a venda acontece.',
      settings: 'Dinheiro e custos',
      startingBalance: 'Dinheiro inicial ({currency})',
      maxInvested: 'Máximo investido ({currency})',
      noLimit: 'Sem limite',
      slippage: 'Slippage (%)',
      feeNote:
        'Cada execução paga a sua taxa taker de {symbol}, de {fee}%, que você pode mudar na página Carteira. A sua conta de negociação não é afetada.',
      run: 'Executar backtest',
      cancel: 'Cancelar',
      running: 'Carregando preços e testando…',
      fixProblems: 'Corrija primeiro os problemas marcados na estratégia.',
      problems: {
        noBuyRule: 'Adicione pelo menos uma regra de compra.',
        noConditions: 'Adicione pelo menos uma condição.',
        tooManyOptional:
          'Isto exige mais condições opcionais do que as que existem.',
        invalidNumber: 'Um destes números não é válido.',
        timeframeTooSmall:
          'O indicador precisa de candles pelo menos tão grandes quanto os testados.',
        unknownLevel: 'Este tipo de pivô não tem este nível.',
        fastNotShorter: 'O período rápido deve ser menor que o lento.'
      },
      results: 'Resultados do backtest',
      empty: 'Execute o backtest para ver como a estratégia teria se saído.',
      outdated:
        'Você mudou algo desde esta execução. Execute de novo para atualizar os resultados.',
      noTrades:
        'Nenhuma regra pôde agir neste período, então nada foi negociado.',
      readyLate:
        '"{condition}" não tinha valor até {date}, porque não há preços anteriores suficientes.',
      neverReady:
        '"{condition}" nunca teve um valor, porque não há preços anteriores suficientes.',
      stats: {
        return: 'Retorno',
        versusHold: 'Comprar e manter: {value}',
        finalValue: 'Valor final',
        drawdown: 'Maior queda',
        winRate: 'Vendas com lucro',
        winRateNote: 'Parte das vendas que deu lucro',
        trades: 'Negociações',
        tradeCounts: '{buys} compras, {sells} vendas',
        profitFactor: 'Fator de lucro',
        profitFactorNote: 'Dinheiro ganho para cada 1 perdido',
        fees: 'Taxas pagas',
        timeInvested: 'Tempo investido',
        realized: 'Lucro das vendas',
        stillHeld: 'Ainda em carteira no fim',
        stillHeldNote: 'Comprado a {price} em média: {result}'
      },
      charts: {
        price: 'Preço e negociações',
        value: 'Valor da conta',
        strategy: 'Estratégia',
        hold: 'Comprar e manter',
        start: 'Início',
        lines: 'Indicadores usados pela estratégia',
        toggleLine: 'Mostrar ou ocultar',
        fixedPrice: 'Preço fixo'
      },
      share: {
        button: 'Copiar link',
        copied:
          'Link copiado. Quem abrir recebe uma cópia desta estratégia, não os seus resultados.',
        copyYourself: 'O navegador não permitiu copiar. Copie o link aqui:',
        fixFirst: 'Corrija os problemas desta estratégia para compartilhar',
        link: 'Link para esta estratégia',
        title: 'Estratégia compartilhada',
        received:
          '"{name}", configurada para {symbol} em candles de {timeframe}:',
        invalid:
          'Este link não contém uma estratégia que possa ser lida. Ele pode ter sido cortado.',
        add: 'Adicionar às minhas estratégias',
        dismiss: 'Dispensar'
      },
      comparison: {
        title: 'Comparar execuções',
        runAll: 'Executar todas as minhas estratégias ({count})',
        needsTwo:
          'Salve pelo menos duas estratégias para executar todas nos mesmos preços.',
        leftOut: 'De fora até que os problemas sejam corrigidos: {names}.',
        empty: 'Cada backtest que você executa aparece aqui, para comparar.',
        clear: 'Limpar',
        strategy: 'Estratégia',
        settings:
          'Dinheiro inicial: {money}. Taxa: {fee}%. Slippage: {slippage}%. Taxas pagas: {paid}.',
        maxInvested: 'Máximo investido: {money}.',
        return: 'Retorno',
        versusHold: 'Contra manter',
        drawdown: 'Maior queda',
        winRate: 'Vendas com lucro',
        trades: 'Negociações',
        actions: 'Ações',
        open: 'Abrir',
        openNote: 'Voltar a esta estratégia e a estes preços',
        remove: 'Remover {name}',
        note: 'Só execuções no mesmo símbolo e período podem ser comparadas diretamente. "Contra manter" é o retorno menos o que comprar e manter teria rendido.'
      },
      trades: {
        title: 'Negociações ({count})',
        time: 'Horário (UTC)',
        rule: 'Regra',
        price: 'Preço',
        quantity: 'Quantidade',
        total: 'Total',
        result: 'Resultado',
        why: 'O que era verdade',
        show: 'Mostrar no gráfico',
        more: 'Mostrar mais (faltam {count})',
        note: 'Os resultados incluem as taxas das compras e da venda. Selecione um horário para ver a negociação no gráfico.'
      }
    },
    history: {
      title: 'Dados de preço',
      result: 'Preços carregados',
      symbol: 'Símbolo',
      timeframe: 'Tamanho do candle',
      from: 'De',
      to: 'Até',
      period: 'Últimos anos',
      years: '{count}A',
      source: 'Fonte',
      sources: { binance: 'Binance', twelveData: 'Twelve Data' },
      sourceNotes: {
        binance:
          'O mesmo contrato que você negocia aqui. É negociado todos os dias, e só desde que foi listado, há cerca de um ano ou menos.',
        twelveData:
          'O mercado real, com preços muito mais antigos. As ações são negociadas só em dias úteis, no horário do mercado dos EUA, e ajustadas por desdobramentos.'
      },
      key: 'Chave de API do Twelve Data',
      saveKey: 'Salvar',
      keyNote:
        'Fica neste navegador e é enviada somente ao Twelve Data. Use a sua própria chave: o plano gratuito é para uso pessoal.',
      getKey: 'Obter uma chave gratuita',
      keySaved: 'Chave de API salva neste navegador.',
      removeKey: 'Remover',
      load: 'Ver preços',
      cancel: 'Cancelar',
      empty: 'Escolha um símbolo e um período para ver os preços.',
      loading: 'Carregando preços…',
      waiting:
        'O Twelve Data limita as requisições por minuto. O carregamento continua sozinho em menos de um minuto.',
      loaded: '{count} candles de {source}, de {from} a {to}',
      startsLate: 'Não há preços anteriores: estes começam em {date}.',
      errors: {
        invalidRange:
          'Escolha uma data inicial anterior à final e que não esteja no futuro.',
        missingKey: 'Adicione primeiro a sua chave de API do Twelve Data.',
        invalidKey: 'O Twelve Data não aceitou esta chave de API.',
        planLimit: 'O seu plano do Twelve Data não inclui este símbolo.',
        dailyLimit:
          'Você usou todas as suas requisições do Twelve Data de hoje. Elas são renovadas à meia-noite UTC.',
        tooMany:
          'São mais de 100.000 candles. Escolha um período menor ou um candle maior.',
        noData: 'Não há preços para este período.',
        unavailable:
          'Não foi possível carregar os preços. Verifique sua conexão e tente novamente.'
      }
    },
    ticker: {
      symbols: 'Símbolos',
      change: 'Variação 24h',
      high: 'Máxima 24h',
      low: 'Mínima 24h',
      volume: 'Volume 24h'
    },
    connection: {
      connecting: 'Conectando…',
      live: 'Ao vivo',
      reconnecting: 'Reconectando…'
    },
    chart: {
      timeframe: 'Período',
      loading: 'Carregando gráfico',
      feedNote: {
        spot: 'Preços de {feed} na Binance',
        futures: 'Preços do perpétuo {feed} na Binance Futures'
      },
      buy: 'Compra',
      sell: 'Venda',
      entry: 'Entrada',
      liquidation: 'Liq.',
      spot: 'Spot'
    },
    orderForm: {
      title: 'Ordem',
      type: 'Tipo de ordem',
      market: 'Mercado',
      limit: 'Limite',
      stop: 'Stop',
      size: 'Quantidade ({unit})',
      price: 'Preço ({unit})',
      triggerPrice: 'Preço de disparo ({unit})',
      marketNote: 'Executa agora ao melhor preço disponível.',
      stopNote:
        'Espera este preço e então executa a mercado. Para vender, use um preço abaixo do atual. Para comprar, acima.',
      reduceOnly: 'Só reduzir: nunca abre posição',
      stopLoss: 'Stop loss',
      takeProfit: 'Take profit',
      optional: 'Opcional',
      paused:
        'Pausado até que o período em que você esteve fora possa ser verificado. Uma nova tentativa é feita a cada 30 segundos.',
      mode: 'Modo',
      spot: 'Spot',
      canSpend: 'Pode gastar ({asset})',
      spotBalance: 'Saldo de {asset}',
      canSell: 'Pode vender ({asset})',
      buySpot: 'Comprar',
      sellSpot: 'Vender',
      orderValue: 'Valor da ordem',
      margin: 'Margem',
      buyingPower: 'Poder de compra',
      fees: 'Taxa maker / taker',
      leverageRejected:
        'Saldo disponível em {quote} insuficiente para {leverage}x. Adicione fundos ou reduza a posição.',
      buy: 'Comprar / Long',
      sell: 'Vender / Short',
      errors: {
        invalidQty: 'Informe uma quantidade válida.',
        invalidPrice: 'Informe um preço válido.',
        belowMinNotional:
          'O valor da ordem deve ser de pelo menos {min} {quote}.',
        insufficientMargin:
          'Saldo disponível em {quote} insuficiente. Adicione fundos na carteira ou aumente a alavancagem.',
        insufficientFunds:
          'Saldo disponível em {quote} insuficiente. Adicione fundos na carteira.',
        insufficientSpotBalance: 'Você só pode vender até {available} {base}.',
        marketUnavailable: 'Dados de mercado indisponíveis no momento.',
        stopWrongSide:
          'Um stop de venda deve ficar abaixo do preço atual, e um stop de compra acima.',
        nothingToReduce: 'Não há posição para esta ordem reduzir.',
        exitsNotOpening:
          'Esta ordem apenas fecha sua posição, então não pode ter stop loss nem take profit.',
        invalidStopLoss:
          'O stop loss deve ficar abaixo do preço de entrada em uma compra, e acima em uma venda.',
        invalidTakeProfit:
          'O take profit deve ficar acima do preço de entrada em uma compra, e abaixo em uma venda.'
      }
    },
    orderConfirm: {
      title: 'Confirmar ordem',
      closePosition: 'Fechar posição',
      limitPrice: 'Preço limite',
      triggerPrice: 'Preço de disparo',
      estimatedPrice: 'Preço estimado de execução',
      estimatedFee: 'Taxa estimada',
      liquidationPrice: 'Preço de liq. estimado',
      yes: 'Sim',
      confirmBuy: 'Confirmar compra',
      confirmSell: 'Confirmar venda',
      cancel: 'Cancelar'
    },
    notifications: {
      title: 'Notificações de ordens',
      dismiss: 'Dispensar',
      placed: {
        limit: 'Ordem limite enviada',
        stop: 'Ordem stop enviada',
        buy: 'Comprar {qty} {base} a {price} {quote}',
        sell: 'Vender {qty} {base} a {price} {quote}'
      },
      filled: {
        order: 'Ordem executada',
        stop: 'Ordem stop executada',
        buy: 'Comprou {qty} {base} a {price} {quote}',
        sell: 'Vendeu {qty} {base} a {price} {quote}'
      }
    },
    account: {
      title: 'Conta',
      wallet: 'Saldo da carteira',
      unrealizedPnl: 'PnL não realizado',
      equity: 'Patrimônio',
      usedMargin: 'Margem em uso',
      available: 'Disponível',
      addFunds: 'Adicionar fundos'
    },
    walletBalance: {
      usedFor: 'Usado em {symbols}',
      usedForMany: 'Usado em {symbol} e mais {count}'
    },
    indicators: {
      title: 'Indicadores',
      show: 'Mostrar',
      hide: 'Ocultar',
      showAll: 'Mostrar todos',
      hideAll: 'Ocultar todos',
      showList: 'Mostrar lista ({count})',
      hideList: 'Ocultar lista',
      settings: 'Configurar',
      remove: 'Remover',
      defaults: 'Padrão',
      cancel: 'Cancelar',
      ok: 'Ok',
      names: {
        movingAverage: 'Média Móvel',
        bollinger: 'Bandas de Bollinger',
        ichimoku: 'Nuvem de Ichimoku',
        pivots: 'Pivôs',
        rsi: 'Índice de Força Relativa (RSI)',
        macd: 'MACD'
      },
      shortNames: {
        movingAverage: 'MM',
        bollinger: 'BB',
        ichimoku: 'Nuvem de Ichimoku',
        pivots: 'Pivôs',
        rsi: 'RSI',
        macd: 'MACD'
      },
      tabs: { inputs: 'Parâmetros', style: 'Estilo' },
      methods: { sma: 'Simples', ema: 'Exponencial', wma: 'Ponderada' },
      sources: {
        close: 'fechamento',
        open: 'abertura',
        high: 'máxima',
        low: 'mínima',
        hl2: 'hl2',
        hlc3: 'hlc3',
        ohlc4: 'ohlc4'
      },
      pivotTypes: {
        traditional: 'Tradicional',
        fibonacci: 'Fibonacci',
        woodie: 'Woodie',
        classic: 'Clássico',
        dm: 'DM',
        camarilla: 'Camarilla'
      },
      pivotTimeframes: {
        auto: 'Automático',
        day: 'Diário',
        week: 'Semanal',
        month: 'Mensal',
        year: 'Anual'
      },
      positions: { left: 'Esquerda', right: 'Direita' },
      fields: {
        method: 'Tipo',
        length: 'Período',
        source: 'Fonte',
        offset: 'Deslocamento',
        color: 'Cor',
        lineWidth: 'Espessura da linha',
        conversionPeriods: 'Períodos da Linha de Conversão',
        basePeriods: 'Períodos da Linha de Base',
        laggingPeriods: 'Períodos do Lagging Span 2',
        displacement: 'Deslocamento',
        conversionLine: 'Linha de Conversão',
        baseLine: 'Linha de Base',
        laggingSpan: 'Lagging Span',
        leadingSpanA: 'Leading Span A',
        leadingSpanB: 'Leading Span B',
        cloudUp: 'Nuvem, span A acima',
        cloudDown: 'Nuvem, span B acima',
        multiplier: 'Desvios Padrão',
        basis: 'Média',
        upperBand: 'Banda Superior',
        lowerBand: 'Banda Inferior',
        background: 'Fundo',
        upperLevel: 'Nível Superior',
        lowerLevel: 'Nível Inferior',
        fastLength: 'Período Rápido',
        slowLength: 'Período Lento',
        signalLength: 'Período do Sinal',
        macdLine: 'Linha MACD',
        signalLine: 'Linha de Sinal',
        histogramUp: 'Histograma, acima de zero',
        histogramDown: 'Histograma, abaixo de zero',
        type: 'Tipo',
        pivotsTimeframe: 'Período dos Pivôs',
        pivotsBack: 'Número de Pivôs Anteriores',
        labels: 'Rótulos',
        showLabels: 'Mostrar Rótulos',
        showPrices: 'Mostrar Preços',
        labelsPosition: 'Posição dos Rótulos',
        levels: 'Níveis'
      }
    },
    feeSettings: {
      title: 'Taxas de negociação',
      note: 'Use as taxas de outra plataforma. A taxa taker vale para ordens a mercado, ordens limite que cruzam o livro e liquidações; a taxa maker vale para ordens limite que ficam no livro antes de executar. Uma taxa maker negativa é um rebate. As mudanças valem para execuções futuras, e redefinir a conta as mantém.',
      maker: 'Taxa maker (%)',
      taker: 'Taxa taker (%)',
      save: 'Salvar',
      defaults: 'Padrão',
      saved: 'Taxas de {symbol} salvas.',
      restored: 'Taxas de {symbol} restauradas para o padrão.',
      invalid:
        'A taxa maker deve estar entre {minMaker}% e {max}%, e a taxa taker entre 0% e {max}%.'
    },
    depositForm: {
      title: 'Adicionar fundos',
      currency: 'Moeda',
      amount: 'Valor ({currency})',
      submit: 'Adicionar fundos',
      added: '{amount} {currency} adicionados.',
      invalidAmount: 'Informe um valor entre {min} e {max}.'
    },
    fundsHistory: {
      title: 'Histórico de fundos',
      filter: 'Filtrar por moeda',
      all: 'Todas',
      time: 'Hora (UTC)',
      type: 'Tipo',
      market: 'Mercado',
      currency: 'Moeda',
      amount: 'Valor',
      balance: 'Saldo',
      initial: 'Saldo inicial',
      deposit: 'Depósito',
      trade: 'Negociação',
      liquidation: 'Liquidação',
      lossCovered: 'Perda coberta',
      spotBuy: 'Compra spot',
      spotSell: 'Venda spot',
      empty: 'Nenhum lançamento ainda.'
    },
    liquidation: {
      message:
        'Sua posição {side} de {qty} em {symbol} foi liquidada a {price} {quote}. Suas ordens abertas em {quote} foram canceladas.',
      dismiss: 'Dispensar'
    },
    simulation: {
      title: 'Enquanto você esteve fora',
      running: 'Verificando o que o mercado fez…',
      checkedUpTo: 'Verificado até {time} UTC',
      failed:
        'Não foi possível carregar os dados de mercado. As negociações continuam pausadas e uma nova tentativa será feita em breve.',
      retry: 'Tentar novamente',
      blocked:
        'Você pode continuar negociando {available}. As ordens e posições abertas em {waiting} ficam em espera e serão verificadas quando os dados puderem ser carregados.',
      continueWithout: 'Continuar assim',
      notChecked: 'Ainda não verificado: {waiting}.',
      nothingHappened: 'Nenhuma ordem foi executada e nada foi liquidado.',
      fill: '{market}: {side} de {qty} {base} em {symbol} executada a {price} {quote}.',
      stopFill:
        'Stop atingido. {market}: {side} de {qty} {base} em {symbol} executada a {price} {quote}.',
      cancelled: 'Ordens abertas canceladas: {count}.',
      estimated:
        'Horário estimado: os dados detalhados de mercado não estão mais disponíveis.',
      close: 'Fechar'
    },
    session: {
      title: 'O Testnet está aberto em outra aba',
      description:
        'Sua conta roda em uma aba por vez. Esta aba assume quando a outra for fechada.'
    },
    spotBalance: {
      title: '{asset} spot',
      boughtOn: 'Comprado em {symbol}',
      available: 'Disponível para venda',
      avgCost: 'Custo médio',
      value: 'Valor',
      unrealizedPnl: 'PnL não realizado'
    },
    live: {
      title: 'Estratégias ao vivo',
      start: 'Operar ao vivo',
      startNote:
        'Negocia {symbol} spot com {money} da sua conta, verificando as regras sempre que um candle de {timeframe} fecha. Usa sempre os preços da Binance.',
      startButton: 'Começar a operar ao vivo',
      started: 'Iniciada. Mudanças posteriores na estratégia não a afetam.',
      startFailures: {
        invalidStrategy: 'Corrija antes os problemas marcados na estratégia.',
        symbolBusy:
          'Uma estratégia já está negociando {symbol}. Pare-a antes de iniciar outra.',
        insufficientFunds:
          'Sua conta não tem {money} livres. Adicione fundos ou reduza o dinheiro inicial.',
        marketUnavailable:
          'Os dados de mercado ainda não estão prontos. Tente novamente em instantes.'
      },
      strategy: 'Estratégia',
      status: 'Status',
      statuses: {
        running: 'Em execução',
        retrying: 'Sem preços, tentando de novo',
        stopped: 'Parada'
      },
      nextCheck: 'Próxima verificação às {time} UTC',
      failed:
        'Não foi possível carregar os preços. Nova tentativa a cada 30 segundos.',
      stoppedAt: 'Parada às {time} UTC',
      stop: 'Parar',
      stopAndSell: 'Parar e vender',
      sellFailed:
        'A venda foi recusada, então ela continua em execução. Você pode pará-la sem vender.',
      remove: 'Remover',
      value: 'Valor',
      return: 'Retorno',
      holding: 'Em carteira',
      holdingAt: '{qty} {base} a {price}',
      cash: 'Dinheiro restante',
      missing:
        'Ainda não há preços passados suficientes para {targets}. Condições que dependem disso contam como falsas.',
      issues: {
        noFunds:
          'Não executou a {side} às {time} UTC: não há {quote} livre suficiente na sua conta.',
        noCoins:
          'Não executou a {side} às {time} UTC: o {base} dela está reservado para suas ordens abertas.',
        refused: 'Não executou a {side} às {time} UTC: a ordem foi recusada.',
        soldByHand:
          'Parte do {base} dela foi vendida fora da estratégia. Percebido às {time} UTC e contado como vendido a esse preço.'
      },
      rules: 'Regras',
      trades: 'Negociações ({count})',
      tradeCount: 'Negociações',
      noTrades: 'Nada negociado ainda.',
      missed: 'Executada ao preço da época, porque a página estava fechada.',
      soldOnStop: 'Vendido ao parar',
      note: 'A página precisa estar aberta para operar a preços ao vivo. O que ficou para trás enquanto ela estava fechada é calculado quando você volta, aos preços da época.'
    },
    performance: {
      summary: 'Resumo',
      profit: 'Lucro',
      profitNote: '{open} disso ainda está aberto',
      return: 'Retorno',
      returnNote: 'Sobre os {amount} que você colocou',
      value: 'Valor da conta',
      valueNote: 'Saldo e tudo que está aberto',
      drawdown: 'Maior queda',
      drawdownNote: 'A partir do maior valor',
      winRate: 'Taxa de acerto',
      winRateNote: '{wins} de {count} negociações fechadas',
      profitFactor: 'Fator de lucro',
      profitFactorNote: 'Ganho para cada 1 perdido',
      averageWin: 'Ganho médio',
      averageLoss: 'Perda média',
      best: 'Melhor: {amount}',
      worst: 'Pior: {amount}',
      chart: 'Valor da conta ao longo do tempo',
      putIn: 'Colocado',
      failed:
        'Não foi possível carregar os preços passados. Nova tentativa a cada minuto.',
      loading: 'Carregando preços passados',
      bySymbol: 'Por símbolo',
      bySymbolNote: 'Resultados já com as taxas.',
      symbol: 'Símbolo',
      closed: 'Negociações fechadas',
      closedResult: 'Fechado',
      openResult: 'Ainda aberto',
      fees: 'Taxas',
      total: 'Total',
      lossCovered: 'Perdas além do saldo, cobertas',
      noTrades: 'Nada negociado nesta moeda ainda.',
      trades: 'Negociações fechadas',
      tradesNote:
        'Cada vez que uma posição ou um saldo spot foi fechado, mesmo em parte. Já com as taxas.',
      noClosed: 'Nenhuma negociação fechada ainda.',
      position: 'Posição',
      quantity: 'Quantidade',
      closePrice: 'Fechado a',
      result: 'Resultado',
      showMore: 'Mostrar mais (faltam {count})'
    },
    ordersPanel: {
      strategies: 'Estratégias',
      strategiesEmpty:
        'Nenhuma estratégia ao vivo. Inicie uma na página Backtest.',
      spot: 'Spot',
      spotEmpty: 'Nenhum saldo spot.',
      margin: 'Margem',
      market: 'Mercado',
      type: 'Tipo',
      types: {
        limit: 'Limite',
        stop: 'Stop',
        stopLoss: 'Stop loss',
        takeProfit: 'Take profit'
      },
      reduceOnly: 'Só reduzir',
      balance: 'Saldo',
      available: 'Disponível',
      avgCost: 'Custo médio',
      value: 'Valor',
      sellAll: 'Vender tudo',
      positions: 'Posições',
      orders: 'Ordens abertas',
      fills: 'Execuções',
      positionsEmpty: 'Nenhuma posição aberta.',
      ordersEmpty: 'Nenhuma ordem aberta.',
      fillsEmpty: 'Nenhuma execução ainda.',
      symbol: 'Símbolo',
      side: 'Lado',
      size: 'Qtd.',
      entry: 'Entrada',
      mark: 'Marcação',
      liquidationPrice: 'Preço de liq.',
      price: 'Preço',
      time: 'Hora (UTC)',
      liquidity: 'Liquidez',
      fee: 'Taxa',
      unrealizedPnl: 'PnL não realizado',
      realizedPnl: 'PnL realizado',
      long: 'Long',
      short: 'Short',
      buy: 'Compra',
      sell: 'Venda',
      maker: 'Maker',
      taker: 'Taker',
      liquidation: 'Liquidação',
      close: 'Fechar',
      cancel: 'Cancelar'
    },
    orderBook: {
      title: 'Livro de ofertas',
      price: 'Preço',
      size: 'Qtd.',
      total: 'Total',
      spread: 'Spread',
      widenSpread: 'Aumentar spread',
      narrowSpread: 'Diminuir spread'
    },
    recentTrades: {
      title: 'Negócios recentes',
      price: 'Preço',
      size: 'Qtd.',
      time: 'Hora (UTC)'
    }
  },
  error: {
    connectionError: 'Erro de Conexão',
    retry: 'Tentar Novamente',
    goToLogin: 'Ir para Login'
  }
}
