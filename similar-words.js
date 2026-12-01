(() => {
  const groups = [
    { accept: "v. 接受", except: "prep. 除……之外", expect: "v. 预期，期待" },
    { access: "n. 进入或使用的权利", excess: "n. 过量，过度", assess: "v. 评估" },
    { adapt: "v. 适应，改编", adopt: "v. 采用，收养", adept: "adj. 熟练的" },
    { advice: "n. 建议", advise: "v. 建议，劝告" },
    { affect: "v. 影响", effect: "n. 影响，效果" },
    { again: "adv. 再一次", against: "prep. 反对，紧靠" },
    { alone: "adj. 独自的", along: "prep. 沿着" },
    { altitude: "n. 海拔，高度", attitude: "n. 态度", aptitude: "n. 天资，能力倾向" },
    { angel: "n. 天使", angle: "n. 角度", ankle: "n. 脚踝" },
    { appeal: "v. 呼吁，吸引", appear: "v. 出现，似乎" },
    { area: "n. 地区，面积", arena: "n. 竞技场，活动领域", era: "n. 时代，年代" },
    { assure: "v. 向某人保证", ensure: "v. 确保", insure: "v. 给……投保" },
    { breath: "n. 呼吸，气息", breathe: "v. 呼吸", breadth: "n. 宽度，广度" },
    { career: "n. 职业生涯", carrier: "n. 携带者，运输工具" },
    { casual: "adj. 随意的，非正式的", causal: "adj. 因果关系的" },
    { character: "n. 性格，人物，文字", characteristic: "n. 特征；adj. 典型的" },
    { cloth: "n. 布，布料", clothes: "n. 衣服" },
    { coarse: "adj. 粗糙的", course: "n. 课程，过程" },
    { college: "n. 学院，大学", colleague: "n. 同事" },
    { compliment: "n. 赞美，称赞", complement: "v. 补充，使完整" },
    { conscious: "adj. 有意识的，察觉到的", conscience: "n. 良心，良知" },
    { contact: "n. 联系，接触", contract: "n. 合同，契约", contrast: "n. 对比，差异" },
    { council: "n. 委员会", counsel: "n. 劝告，法律顾问" },
    { dairy: "n. 奶制品", diary: "n. 日记" },
    { decent: "adj. 像样的，得体的", descent: "n. 下降，出身", dissent: "n. 异议，反对" },
    { desert: "n. 沙漠；v. 抛弃", dessert: "n. 餐后甜点" },
    { device: "n. 装置，设备", devise: "v. 设计，想出" },
    { distinct: "adj. 不同的，清楚的", distant: "adj. 遥远的" },
    { economic: "adj. 经济的，经济学的", economical: "adj. 节省的，经济实惠的" },
    { emit: "v. 发出，排放", omit: "v. 省略，遗漏" },
    { especially: "adv. 尤其", specially: "adv. 专门地，特意地" },
    { experience: "n. 经验，经历", experiment: "n. 实验；v. 做实验" },
    { expand: "v. 扩大，扩展", expend: "v. 花费，耗费" },
    { expert: "n. 专家", export: "v. 出口，输出" },
    { extend: "v. 延伸，延长", extent: "n. 范围，程度", intend: "v. 打算" },
    { extensive: "adj. 广泛的，大范围的", intensive: "adj. 密集的，加强的" },
    { formally: "adv. 正式地", formerly: "adv. 从前，以前" },
    { human: "adj. 人类的", humane: "adj. 人道的，仁慈的" },
    { idle: "adj. 闲着的", ideal: "adj. 理想的", idol: "n. 偶像" },
    { introduction: "n. 介绍，引言", instruction: "n. 指示，说明" },
    { later: "adv. 后来，稍后", latter: "n. 后者；adj. 后一半的", letter: "n. 字母，信" },
    { literary: "adj. 文学的", literal: "adj. 字面上的", literacy: "n. 读写能力" },
    { lose: "v. 失去，输掉", loose: "adj. 松的，不牢固的" },
    { major: "adj. 主要的；n. 专业", mayor: "n. 市长" },
    { medal: "n. 奖牌", metal: "n. 金属", mental: "adj. 精神的，心理的" },
    { million: "num. 百万", billion: "num. 十亿" },
    { moral: "adj. 道德的", morale: "n. 士气，斗志", mortal: "adj. 终有一死的" },
    { personal: "adj. 个人的", personnel: "n. 全体人员，人事部门" },
    { precede: "v. 在……之前", proceed: "v. 继续进行" },
    { principal: "adj. 主要的；n. 校长", principle: "n. 原则，原理" },
    { protect: "v. 保护", project: "n. 项目；v. 投射" },
    { quiet: "adj. 安静的", quite: "adv. 相当，完全", quit: "v. 停止，退出" },
    { receipt: "n. 收据，收到", recipe: "n. 食谱，配方" },
    { recognize: "v. 认出，认可", recognition: "n. 识别，认可" },
    { reduce: "v. 减少，降低", induce: "v. 诱导，引起", deduce: "v. 推断" },
    { reserve: "v. 预订，保留", reverse: "v. 倒转，颠倒" },
    { rise: "v. 上升，起身（不及物）", raise: "v. 举起，提高（及物）", arise: "v. 发生，出现" },
    { sensible: "adj. 明智的，合理的", sensitive: "adj. 敏感的，灵敏的" },
    { severe: "adj. 严重的，严厉的", sever: "v. 切断，断绝", serve: "v. 服务，端上食物" },
    { source: "n. 来源，源头", sauce: "n. 酱汁，调味汁" },
    { staff: "n. 工作人员", stuff: "n. 东西，材料" },
    { stationary: "adj. 静止的", stationery: "n. 文具" },
    { statue: "n. 雕像", status: "n. 地位，状态", statute: "n. 成文法" },
    { system: "n. 系统，制度", systematic: "adj. 系统的，有条理的" },
    { than: "conj. 比", then: "adv. 那时，然后" },
    { through: "prep. 穿过，通过", though: "conj. 虽然", thorough: "adj. 彻底的，详尽的", thought: "n. 想法；think 的过去式" },
    { throat: "n. 喉咙", threat: "n. 威胁", thread: "n. 线，线索" },
    { trial: "n. 试验，审判", trail: "n. 小径，踪迹" },
    { wander: "v. 闲逛，漫游", wonder: "v. 想知道，感到惊奇" },
    { waste: "v. 浪费", waist: "n. 腰，腰围" },
    { weather: "n. 天气", whether: "conj. 是否" }
  ];

  const curated = new Map();
  for (const group of groups) {
    const entries = Object.entries(group).map(([word, meaning]) => ({ word, meaning }));
    for (const entry of entries) {
      curated.set(entry.word, entries.filter(candidate => candidate !== entry));
    }
  }

  const words = new Map();
  for (const entry of window.CET4_WORDS || []) {
    const spelling = entry.word.toLowerCase();
    if (!words.has(spelling)) words.set(spelling, entry);
  }

  function spellingDistance(left, right) {
    let earlier;
    let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
    for (let row = 1; row <= left.length; row++) {
      const current = [row];
      for (let column = 1; column <= right.length; column++) {
        current[column] = Math.min(
          previous[column] + 1,
          current[column - 1] + 1,
          previous[column - 1] + Number(left[row - 1] !== right[column - 1])
        );
        if (row > 1 && column > 1 && left[row - 1] === right[column - 2] && left[row - 2] === right[column - 1]) {
          current[column] = Math.min(current[column], earlier[column - 2] + 1);
        }
      }
      earlier = previous;
      previous = current;
    }
    return previous[right.length];
  }

  function isInflection(left, right) {
    const [base, longer] = left.length < right.length ? [left, right] : [right, left];
    const last = base.at(-1);
    return [base + "s", base + "es", base + "ed", base + "ing",
      base + last + "ed", base + last + "ing"].includes(longer)
      || (last === "e" && (longer === base + "d" || longer === base.slice(0, -1) + "ing"))
      || (last === "y" && [base.slice(0, -1) + "ies", base.slice(0, -1) + "ied"].includes(longer));
  }

  function shortMeaning(text) {
    const first = text.split("|", 1)[0].trim();
    const senses = first.split(/[；;]/).slice(0, 2).join("；");
    return senses.length > 62 ? senses.slice(0, 61).trimEnd() + "…" : senses;
  }

  function sharesSpellingBlock(left, right, length) {
    for (let start = 0; start <= left.length - length; start++) {
      if (right.includes(left.slice(start, start + length))) return true;
    }
    return false;
  }

  function find(word) {
    const spelling = word.toLowerCase();
    const preferred = curated.get(spelling);
    if (preferred) return preferred;

    const candidates = [];
    for (const [other, entry] of words) {
      const shorter = Math.min(spelling.length, other.length);
      if (shorter < 3 || other === spelling || Math.abs(spelling.length - other.length) > 3) continue;
      if (isInflection(spelling, other)) continue;
      const sameStart = spelling[0] === other[0];
      const sameEnd = spelling.slice(-2) === other.slice(-2);
      const closeLongWord = shorter >= 6 && (sameStart || sameEnd)
        && sharesSpellingBlock(spelling, other, Math.max(4, Math.ceil(shorter * 0.6)));
      const distance = spellingDistance(spelling, other);
      if (distance > 3 || (distance === 3 && !closeLongWord)
        || (distance === 2 && (shorter < 5 || (!sameStart && !sameEnd)))) continue;
      candidates.push({ entry, distance, sharedEdge: Number(sameStart) + Number(sameEnd) });
    }

    return candidates.sort((left, right) =>
      left.distance - right.distance || right.sharedEdge - left.sharedEdge
      || (right.entry.frequency || 0) - (left.entry.frequency || 0)
    ).slice(0, 3).map(({ entry }) => ({ word: entry.word, meaning: shortMeaning(entry.meaning) }));
  }

  window.similarWords = {
    find,
    supplementalSpellings: [...curated.keys()].filter(word => !words.has(word)).sort()
  };
})();
