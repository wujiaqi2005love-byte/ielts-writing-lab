from .schemas import Grade, Lesson

QUESTION = ("Some people argue that narrowing the income gap is the most effective way "
            "to make society happier. To what extent do you agree or disagree?")
REFERENCE = (
    "A smaller income gap can improve social well-being, but its impact depends on how the gap is reduced. "
    "I partly agree with the claim because access to essential services matters as much as income distribution.\n\n"
    "Raising the income of the lowest-paid workers can ease financial stress. "
    "When families can afford rent and food without borrowing, they are better able to plan for the future. "
    "For instance, a targeted wage subsidy could help low-paid parents cover childcare costs and remain in work. "
    "This stability can improve life satisfaction even if the highest salaries remain unchanged.\n\n"
    "However, a narrow income gap tells us little about the quality of local services. "
    "A community may have a relatively even distribution of wages and still lack reliable clinics. "
    "Residents with untreated illnesses are unlikely to report high levels of well-being simply because their neighbours earn similar amounts. "
    "Investing in primary healthcare would address the cause of their distress more directly than a policy focused solely on pay.\n\n"
    "In short, raising the incomes of those in financial hardship is worth pursuing, but it should form part of a broader strategy. "
    "Public services and secure employment also determine whether people can live healthy, satisfying lives."
)
ESSAY = (
    "Many people think a smaller income gap make everyone happier. I partly agree with this view.\n\n"
    "Firstly, poor families will have more money and their life will be easy. "
    "For example, they can pay for food and rent. This is good for society.\n\n"
    "However, public services are also important. If a town has no hospital, people may not get treatment even if their incomes are similar.\n\n"
    "In conclusion, governments should reduce big income differences and improve public services."
)
SENTENCES = [
    ("缩小收入差距可以提高社会福祉，但效果取决于如何缩小差距。","改写题意","but 连接两个并列分句，how 引导宾语从句。","Its success depends on how the policy is implemented."),
    ("我部分同意，因为基本服务的可及性与收入分配同样重要。","明确立场","as much as 表示程度相当。","Affordable housing matters as much as job creation."),
    ("提高最低薪工人的收入可以缓解经济压力。","提出论点","Raising 引导动名词短语作主语。","Improving public transport can ease congestion."),
    ("家庭无需借钱即可负担房租和食物时，更有能力为未来做计划。","解释机制","When 从句交代条件，be able to 后接动词原形。","When students receive feedback, they are better able to revise."),
    ("例如，定向工资补贴可以帮助低薪父母承担托育费用并继续工作。","举例","help somebody do，cover 与 remain 并列。","Scholarships help students cover fees and stay in education."),
    ("即使最高薪资不变，这种稳定性也可以提高生活满意度。","回扣题目","even if 引出让步条件。","The scheme helps even if funding remains limited."),
    ("然而，较小的收入差距几乎无法说明本地服务的质量。","引出反论点","tell us little about 表示提供的信息很少。","Test scores tell us little about creativity."),
    ("社区的工资可能较为平均，但仍缺少可靠的诊所。","构造反例","may have 和 lack 共享情态动词。","A city may grow quickly and still lack affordable homes."),
    ("仅因邻居收入相近，未获得治疗的居民也不太可能报告较高幸福感。","解释反例","be unlikely to do 表示可能性低。","Businesses are unlikely to expand without stable demand."),
    ("投资初级医疗比只关注工资的政策更直接地解决这些人的困扰。","提出替代方案","more directly than 比较解决问题的直接程度。","Bus lanes tackle delays more directly than fare cuts."),
    ("简言之，提高经济困难者的收入值得做，但应成为更广泛策略的一部分。","重申立场","be worth doing 后面接动名词。","The programme is worth extending."),
    ("公共服务和稳定就业也决定了人们能否过上健康而充实的生活。","综合判断","whether 引导宾语从句。","Housing costs determine whether workers can save.")
]


def lesson():
    import re

    chains = [
        ("引言", "限定立场", ["回应最有效的主张", "表态部分同意"]),
        ("主体一", "发展支持论点", ["提高低收入", "缓解支出压力", "稳定生活", "提高幸福感"]),
        ("主体二", "比较替代方案", ["收入相近", "医疗不足", "困难持续", "投资公共服务"]),
        ("结论", "权衡后总结", ["提高低收入", "结合公共服务与就业"])
    ]
    return Lesson(
        translation="有人认为缩小收入差距是提高社会幸福感最有效的方式。你在多大程度上同意或不同意？",
        question_type="观点类议论文 · 同意程度",
        keywords=[dict(term="the most effective way", meaning="需要比较措施的效果",
                       example="A clear position should address the claim about effectiveness.")],
        risks=["只列举缩小差距的好处会遗漏关于最有效措施的比较。"],
        positions=[dict(title="部分同意", advice="先写提高低收入的机制，再比较公共服务。"),
                   dict(title="倾向不同意", advice="可以承认收入的作用，同时论证其他措施更直接。")],
        paragraphs=[dict(title=t, purpose=p, chain=c, evidence=para.split(". ")[0] + ".")
                    for (t,p,c), para in zip(chains, REFERENCE.split("\n\n"), strict=True)],
        sentences=[dict(original=s,translation=tr,function=f,grammar=g,transfer=x)
                   for s,(tr,f,g,x) in zip(re.split(r"(?<=\.)\s+",REFERENCE), SENTENCES, strict=True)],
        vocabulary=[dict(term="ease financial stress",meaning="缓解经济压力",example="Stable wages can ease financial stress."),
                    dict(term="address the cause of",meaning="着手解决……的起因",example="Prevention can address the cause of rising costs.")],
        exercises=[dict(kind="中译英",prompt="稳定的收入有助于缓解经济压力。",answer="A stable income can help ease financial stress.",explanation="can help 后可用动词原形。"),
                   dict(kind="语法改错",prompt="A smaller income gap make life easier.",answer="A smaller income gap makes life easier.",explanation="单数主语 gap 搭配 makes。"),
                   dict(kind="句式改写",prompt="用 even if 合并这两句。 Wages are similar. Residents still need good healthcare.",answer="Residents still need good healthcare even if their wages are similar.",explanation="even if 从句提出让步条件。")],
        strengths=["两段分别说明收入政策的机制和公共服务的独立作用。"],
        improvements=["在引言直接说明衡量何为最有效的标准。"],
        plan=["用 5 分钟写出两段的因果链。","独立练写，再核对每段是否回答了题目。"],
        revised_reference=REFERENCE.replace("I partly agree with the claim because access to essential services matters as much as income distribution.",
            "I partly agree: narrowing the gap can relieve financial hardship, yet the most effective policy is the one that directly removes the conditions making people unhappy.")
    )


def grade():
    return Grade(lower=4.5, upper=5.5, summary="固定示例报告。立场清楚，但字数明显不足，第一主体段的因果机制没有展开。",
                 criteria={
                     "task": dict(score=4.5, comment="有清晰立场，但需要充分解释为何两类政策都重要。", evidence=["I partly agree with this view."]),
                     "coherence": dict(score=5.5, comment="分段清楚，第二段最后一句的指代较笼统。", evidence=["This is good for society."]),
                     "lexical": dict(score=5, comment="能表达基本意思，形容词可以更具体。", evidence=["their life will be easy"]),
                     "grammar": dict(score=5, comment="尝试了条件句，但需要检查主谓一致。", evidence=["a smaller income gap make everyone happier"])
                 }, strengths=["全文立场一致。","诊所的反例与题目相关。"],
                 improvements=["补足篇幅并解释可支配收入如何影响生活安全感。","检查单数主语后的一般现在时。"],
                 corrections=[
                     dict(original="Many people think a smaller income gap make everyone happier.",corrected="Many people think a smaller income gap makes society happier.",category="主谓一致",severity="error",explanation="gap 是第三人称单数，谓语用 makes。",transfer="A stable income helps families plan ahead."),
                     dict(original="Firstly, poor families will have more money and their life will be easy.",corrected="First, raising the earnings of low-income families can ease financial pressure.",category="用词具体性",severity="suggestion",explanation="用可解释的经济压力代替宽泛的 easy。",transfer="Reliable housing can ease pressure on families."),
                     dict(original="This is good for society.",corrected="Greater financial security can improve life satisfaction.",category="因果衔接",severity="upgrade",explanation="明确带来幸福感的具体机制。",transfer="Access to care can improve long-term well-being.")
                 ], revised_essay=REFERENCE)
