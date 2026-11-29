import { merge } from 'webpack-merge'
import common from './webpack.common.modelcompare'
import { config_prod } from './webpack.prod.base'

export const config_modelcompare_prod = {}
export default merge(common, config_prod, config_modelcompare_prod)
