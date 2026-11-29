import path from 'path'
import { merge } from 'webpack-merge'
import common from './webpack.common.modelcompare'
import { config_dev } from './webpack.dev.base'

export const config_modelcompare_dev = {
	devServer: {
		static: {
			directory: path.resolve(__dirname, '../dist/ModelCompare'),
		},
		port: 8087,
	},
}
export default merge(common, config_dev, config_modelcompare_dev)
