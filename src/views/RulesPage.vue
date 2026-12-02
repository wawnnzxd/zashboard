<template>
  <div class="relative flex size-full min-h-0 flex-col overflow-hidden">
    <RulesCtrl />
    <RulesTable v-if="isRuleTable" />
    <VirtualScroller
      v-else-if="!isTrace && isVirtualScroller"
      :data="renderRules"
      :size="52"
    >
      <template v-slot="{ item: rule }: { item: Rule }">
        <RuleCard
          :rule="rule"
          :index="ruleIndexMap.get(rule) ?? 0"
        />
      </template>
    </VirtualScroller>
    <div
      v-else
      class="workspace-page-body min-h-0 flex-1 overflow-y-auto"
    >
      <DaeRoutingPanel v-if="isTrace" />
      <div
        v-else-if="rulesTabShow === RULE_TAB_TYPE.PROVIDER"
        class="workspace-rule-grid"
      >
        <div
          v-for="(ruleProvider, index) in renderRulesProvider"
          :key="ruleProvider.name"
          class="base-container min-w-0"
        >
          <RuleProvider
            :ruleProvider="ruleProvider"
            :index="index + 1"
          />
        </div>
      </div>
      <div
        v-else
        class="flex flex-col gap-2"
      >
        <div
          v-for="rule in renderRules"
          :key="rule.payload"
          class="base-container min-w-0"
        >
          <RuleCard
            :rule="rule"
            :index="ruleIndexMap.get(rule) ?? 0"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { renderRules, renderRulesProvider, rulesTabShow } from '@/store/rules'
import VirtualScroller from '@/components/common/VirtualScroller.vue'
import RulesCtrl from '@/components/controls/RulesCtrl'
import RuleCard from '@/components/rules/RuleCard.vue'
import RuleProvider from '@/components/rules/RuleProvider.vue'
import DaeRoutingPanel from '@/components/dae/DaeRoutingPanel.vue'
import RulesTable from '@/components/rules/RulesTable.vue'
import { LIST_DISPLAY_STYLE, RULE_TAB_TYPE } from '@/constant'
import { can } from '@/assembly/backend'
import { fetchRules, rules } from '@/assembly/rules'
import { ruleDisplayStyle } from '@/store/settings'
import type { Rule } from '@/types'
import { computed, provide, ref } from 'vue'

fetchRules()

const expandedRule = ref<string | null>(null)
provide('expandedRule', expandedRule)

const isTrace = computed(() => rulesTabShow.value === RULE_TAB_TYPE.TRACE && can('routingTrace'))
const isRuleTable = computed(
  () => !isTrace.value && ruleDisplayStyle.value === LIST_DISPLAY_STYLE.TABLE,
)
const isVirtualScroller = computed(() => {
  return rulesTabShow.value === RULE_TAB_TYPE.RULES && renderRules.value.length > 200
})

// 行号查表:模板里 rules.indexOf(rule) 是每渲染行对全量规则的 O(N) 身份线性扫,
// 过滤后走非虚拟路径全部挂载时是 200×O(N)
const ruleIndexMap = computed(() => new Map(rules.value.map((rule, index) => [rule, index + 1])))
</script>
