import './style.css';
import './styles/convert3.css';
import {mountConverter} from './converter.js';
document.documentElement.dataset.product='convert';
mountConverter({brand:'Chomp Convert',guided:true});
